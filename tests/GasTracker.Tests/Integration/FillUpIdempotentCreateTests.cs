using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using GasTracker.Core.Entities;
using GasTracker.Core.Interfaces;
using GasTracker.Infrastructure.Data;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace GasTracker.Tests.Integration;

/// <summary>
/// A create that carries a client-chosen id can be repeated: the second Save of the same form
/// returns the fill-up that exists and never reaches YNAB.
/// </summary>
public class FillUpIdempotentCreateTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;
    private readonly Mock<IYnabClient> _ynab;

    public FillUpIdempotentCreateTests(TestWebAppFactory factory)
    {
        _factory = factory;
        _ynab = Mock.Get(factory.Services.GetRequiredService<IYnabClient>());
        _ynab.Reset();
        _ynab.Setup(y => y.GetTransactionsAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<DateOnly?>(), It.IsAny<long?>()))
            .ReturnsAsync(new YnabTransactionPage([], 1));
        _ynab.Setup(y => y.CreateTransactionAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<YnabTransaction>()))
            .ReturnsAsync(() => new YnabTransactionResult($"tx-{Guid.NewGuid():N}", false));
    }

    private sealed record Setup(HttpClient Client, Guid VehicleId);

    /// <summary>A household with one vehicle and YNAB sync switched on, so every create tries a push.</summary>
    private async Task<Setup> SeedAsync()
    {
        var run = Guid.NewGuid().ToString("N")[..8];
        var (client, householdId) = await _factory.CreateClientInNewHouseholdAsync($"idem-{run}");

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var protector = scope.ServiceProvider.GetRequiredService<IDataProtectionProvider>().CreateProtector("YnabApiToken");
        var vehicle = new Vehicle { Id = Guid.NewGuid(), HouseholdId = householdId, Year = 2019, Make = "Honda", Model = "Civic" };
        db.Vehicles.Add(vehicle);
        db.YnabSettings.Add(new YnabSettings
        {
            HouseholdId = householdId,
            ApiToken = protector.Protect($"token-{run}"),
            PlanId = $"plan-{run}",
            AccountId = $"account-{run}",
            Enabled = true,
        });
        await db.SaveChangesAsync();
        return new Setup(client, vehicle.Id);
    }

    private static MultipartFormDataContent Form(Setup setup, string? id, string totalCost = "41.20", string gallons = "11.234", string notes = "first")
    {
        var form = new MultipartFormDataContent
        {
            { new StringContent(setup.VehicleId.ToString()), "vehicleId" },
            { new StringContent("2026-11-30"), "date" },
            { new StringContent("45210"), "odometerMiles" },
            { new StringContent(gallons), "gallons" },
            { new StringContent("3.667"), "pricePerGallon" },
            { new StringContent(totalCost), "totalCost" },
            { new StringContent("Costco"), "stationName" },
            { new StringContent(notes), "notes" },
        };
        if (id is not null)
            form.Add(new StringContent(id), "id");
        return form;
    }

    private Task<int> FillUpCountAsync(Setup setup) => InDbAsync(db =>
        db.FillUps.IgnoreQueryFilters().CountAsync(f => f.VehicleId == setup.VehicleId));

    private async Task<T> InDbAsync<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private void YnabCreatesShouldBe(Times times) =>
        _ynab.Verify(y => y.CreateTransactionAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<YnabTransaction>()), times);

    [Fact]
    public async Task Create_WithId_Returns201AndUsesThatId()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid();

        var response = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString()));

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        response.Headers.Location!.ToString().Should().Be($"/api/fill-ups/{id}");
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("id").GetGuid().Should().Be(id);
        body.GetProperty("ynabSyncStatus").GetString().Should().Be("synced");
        YnabCreatesShouldBe(Times.Once());
    }

    [Fact]
    public async Task Repeat_AfterTheFirstRequestFinished_Returns200WithTheSameFillUp_AndSendsNothingToYnab()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid().ToString();
        var first = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id));
        first.StatusCode.Should().Be(HttpStatusCode.Created);
        var ynabCallsAfterFirst = _ynab.Invocations.Count;

        var second = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id));

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        (await second.Content.ReadAsStringAsync()).Should().Be(await first.Content.ReadAsStringAsync());
        (await FillUpCountAsync(setup)).Should().Be(1);
        _ynab.Invocations.Count.Should().Be(ynabCallsAfterFirst, "a repeat must not reach YNAB at all");
        YnabCreatesShouldBe(Times.Once());
    }

    [Fact]
    public async Task Repeat_WhileTheFirstRequestIsStillInTheYnabPush_Returns200_AndYnabGetsOneCreate()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid().ToString();
        var pushStarted = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var releasePush = new TaskCompletionSource<YnabTransactionPage>(TaskCreationOptions.RunContinuationsAsynchronously);
        _ynab.Setup(y => y.GetTransactionsAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<DateOnly?>(), It.IsAny<long?>()))
            .Returns(() =>
            {
                pushStarted.SetResult();
                return releasePush.Task;
            });

        var first = setup.Client.PostAsync("/api/fill-ups", Form(setup, id));
        await pushStarted.Task.WaitAsync(TimeSpan.FromSeconds(10));

        // The first request has saved its row and is now waiting on YNAB.
        var second = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id));

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        (await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString().Should().Be(id);
        first.IsCompleted.Should().BeFalse();
        YnabCreatesShouldBe(Times.Never());

        releasePush.SetResult(new YnabTransactionPage([], 1));
        (await first).StatusCode.Should().Be(HttpStatusCode.Created);
        (await FillUpCountAsync(setup)).Should().Be(1);
        YnabCreatesShouldBe(Times.Once());
    }

    [Fact]
    public async Task Repeat_WithADifferentAmount_Returns409_AndKeepsTheStoredFillUp()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid();
        (await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString()))).StatusCode.Should().Be(HttpStatusCode.Created);

        var second = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString(), totalCost: "42.10"));

        second.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var body = await second.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("error").GetString().Should().Be(
            "A fill-up with this id already exists with different details. If you already saved this fill-up, edit it from the fill-up list.");
        var stored = await InDbAsync(db => db.FillUps.IgnoreQueryFilters().SingleAsync(f => f.Id == id));
        stored.TotalCost.Should().Be(41.20m);
        YnabCreatesShouldBe(Times.Once());
    }

    [Fact]
    public async Task Repeat_DifferingOnlyBelowStoredPrecisionOrInUncomparedFields_Returns200_AndChangesNothing()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid();
        (await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString()))).StatusCode.Should().Be(HttpStatusCode.Created);

        // 11.2344 rounds to the stored 11.234; notes are not part of the comparison.
        var second = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString(), gallons: "11.2344", notes: "second"));

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        var stored = await InDbAsync(db => db.FillUps.IgnoreQueryFilters().SingleAsync(f => f.Id == id));
        stored.Notes.Should().Be("first");
        stored.Gallons.Should().Be(11.234m);
    }

    [Fact]
    public async Task Repeat_WithAReceipt_IgnoresTheReceipt()
    {
        var setup = await SeedAsync();
        var id = Guid.NewGuid();
        (await setup.Client.PostAsync("/api/fill-ups", Form(setup, id.ToString()))).StatusCode.Should().Be(HttpStatusCode.Created);
        var form = Form(setup, id.ToString());
        var file = new ByteArrayContent(new byte[64]);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(file, "receipt", "receipt.png");

        var second = await setup.Client.PostAsync("/api/fill-ups", form);

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        (await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("receiptUrl").ValueKind.Should().Be(JsonValueKind.Null);
    }

    [Theory]
    [InlineData("not-a-guid")]
    [InlineData("")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task Create_WithAMalformedOrZeroId_Returns400_AndSavesNothing(string id)
    {
        var setup = await SeedAsync();

        var response = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id));

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("errors").GetProperty("id")[0].GetString().Should().Be("Id must be a non-empty GUID");
        (await FillUpCountAsync(setup)).Should().Be(0);
        _ynab.Invocations.Should().BeEmpty();
    }

    [Fact]
    public async Task Create_WithoutId_TwiceCreatesTwoFillUps_AsBefore()
    {
        var setup = await SeedAsync();

        var first = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id: null));
        var second = await setup.Client.PostAsync("/api/fill-ups", Form(setup, id: null));

        first.StatusCode.Should().Be(HttpStatusCode.Created);
        second.StatusCode.Should().Be(HttpStatusCode.Created);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var secondId = (await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        firstId.Should().NotBe(Guid.Empty);
        secondId.Should().NotBe(firstId);
        (await FillUpCountAsync(setup)).Should().Be(2);
        YnabCreatesShouldBe(Times.Exactly(2));
    }

    [Fact]
    public async Task Create_WithAnInvalidReceipt_Returns400_AndSavesNothing()
    {
        var setup = await SeedAsync();
        var form = Form(setup, Guid.NewGuid().ToString());
        var file = new ByteArrayContent(new byte[64]);
        file.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        form.Add(file, "receipt", "receipt.txt");

        var response = await setup.Client.PostAsync("/api/fill-ups", form);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("errors").TryGetProperty("receipt", out _).Should().BeTrue();
        (await FillUpCountAsync(setup)).Should().Be(0);
        _ynab.Invocations.Should().BeEmpty();
    }
}

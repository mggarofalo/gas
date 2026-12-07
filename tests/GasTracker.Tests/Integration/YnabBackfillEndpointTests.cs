using System.Net;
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
/// Backfilled fill-ups come from transactions already in the budget, so they must be
/// linked to them and never pushed to YNAB again.
/// </summary>
public class YnabBackfillEndpointTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;
    private readonly Mock<IYnabClient> _ynab;

    public YnabBackfillEndpointTests(TestWebAppFactory factory)
    {
        _factory = factory;
        _ynab = Mock.Get(factory.Services.GetRequiredService<IYnabClient>());
        _ynab.Reset();
    }

    private sealed record Setup(HttpClient Client, Guid HouseholdId, Guid VehicleId, string PlanId, string AccountId);

    private async Task<Setup> SeedAsync()
    {
        var run = Guid.NewGuid().ToString("N")[..8];
        var (client, householdId) = await _factory.CreateClientInNewHouseholdAsync($"backfill-{run}");

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var protector = scope.ServiceProvider.GetRequiredService<IDataProtectionProvider>().CreateProtector("YnabApiToken");

        var vehicle = new Vehicle { Id = Guid.NewGuid(), HouseholdId = householdId, Year = 2019, Make = "Honda", Model = "Civic" };
        var planId = $"plan-{run}";
        var accountId = $"account-{run}";
        db.Vehicles.Add(vehicle);
        db.YnabSettings.Add(new YnabSettings
        {
            HouseholdId = householdId,
            ApiToken = protector.Protect($"token-{run}"),
            PlanId = planId,
            AccountId = accountId,
            Enabled = true,
        });
        await db.SaveChangesAsync();

        return new Setup(client, householdId, vehicle.Id, planId, accountId);
    }

    private void TransactionsAre(Setup setup, params YnabTransactionRead[] transactions) =>
        _ynab.Setup(y => y.GetTransactionsAsync(It.IsAny<string>(), setup.PlanId, It.IsAny<string?>(), It.IsAny<DateOnly?>(), It.IsAny<long?>()))
            .ReturnsAsync(new YnabTransactionPage(transactions.ToList(), 1));

    private static YnabTransactionRead Transaction(Setup setup, string id, string memo) =>
        new(id, "2026-05-01", -36000, "Shell", memo, null, setup.AccountId, null);

    private static Task<HttpResponseMessage> BackfillAsync(Setup setup) =>
        setup.Client.PostAsJsonAsync("/api/admin/ynab-backfill", new
        {
            vehicleMappings = new Dictionary<string, Guid> { ["Civic"] = setup.VehicleId },
            dryRun = false,
        });

    private async Task<T> InDbAsync<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    [Fact]
    public async Task Backfill_LinksEachFillUpToItsTransaction()
    {
        var setup = await SeedAsync();
        var txId = $"tx-{Guid.NewGuid():N}";
        TransactionsAre(setup, Transaction(setup, txId, "Civic, 87, $3.600, 45210"));

        var response = await BackfillAsync(setup);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("imported").GetInt32().Should().Be(1);

        var fillUp = await InDbAsync(db => db.FillUps.IgnoreQueryFilters().SingleAsync(f => f.VehicleId == setup.VehicleId));
        fillUp.YnabTransactionId.Should().Be(txId);
        fillUp.YnabSyncStatus.Should().Be("synced");
    }

    [Fact]
    public async Task SyncAfterBackfill_CreatesNoYnabTransaction()
    {
        var setup = await SeedAsync();
        var txId = $"tx-{Guid.NewGuid():N}";
        TransactionsAre(setup, Transaction(setup, txId, "Civic, 87, $3.600, 45210"));
        (await BackfillAsync(setup)).StatusCode.Should().Be(HttpStatusCode.OK);
        var fillUpId = await InDbAsync(db => db.FillUps.IgnoreQueryFilters()
            .Where(f => f.VehicleId == setup.VehicleId).Select(f => f.Id).SingleAsync());

        var sync = await setup.Client.PostAsync($"/api/fill-ups/{fillUpId}/ynab-sync", null);

        sync.IsSuccessStatusCode.Should().BeTrue();
        _ynab.Verify(y => y.CreateTransactionAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<YnabTransaction>()), Times.Never);
        var fillUp = await InDbAsync(db => db.FillUps.IgnoreQueryFilters().SingleAsync(f => f.Id == fillUpId));
        fillUp.YnabTransactionId.Should().Be(txId);
        fillUp.YnabSyncStatus.Should().Be("synced");
    }

    [Fact]
    public async Task Backfill_SkipsTransactionAlreadyLinkedToAFillUp()
    {
        var setup = await SeedAsync();
        var txId = $"tx-{Guid.NewGuid():N}";
        TransactionsAre(setup, Transaction(setup, txId, "Civic, 87, $3.600, 45210"));
        (await BackfillAsync(setup)).StatusCode.Should().Be(HttpStatusCode.OK);

        // The owner corrected the memo's odometer in YNAB, so vehicle/date/odometer no longer match.
        TransactionsAre(setup, Transaction(setup, txId, "Civic, 87, $3.600, 45999"));
        var second = await BackfillAsync(setup);

        second.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await second.Content.ReadFromJsonAsync<JsonElement>();
        body.GetProperty("imported").GetInt32().Should().Be(0);
        body.GetProperty("skipped").GetInt32().Should().Be(1);
        (await InDbAsync(db => db.FillUps.IgnoreQueryFilters().CountAsync(f => f.VehicleId == setup.VehicleId))).Should().Be(1);
    }

    [Fact]
    public async Task Backfill_ApprovesAPendingImportOfTheSameTransaction()
    {
        var setup = await SeedAsync();
        var txId = $"tx-{Guid.NewGuid():N}";
        var importId = await InDbAsync(async db =>
        {
            var import = new YnabImport
            {
                HouseholdId = setup.HouseholdId,
                YnabTransactionId = txId,
                Date = new DateOnly(2026, 5, 1),
                PayeeName = "Shell",
                AmountMilliunits = -36000,
                Gallons = 10m,
                PricePerGallon = 3.6m,
                OdometerMiles = 45210,
                VehicleId = setup.VehicleId,
            };
            db.YnabImports.Add(import);
            await db.SaveChangesAsync();
            return import.Id;
        });
        TransactionsAre(setup, Transaction(setup, txId, "Civic, 87, $3.600, 45210"));

        (await BackfillAsync(setup)).StatusCode.Should().Be(HttpStatusCode.OK);
        var approveAll = await setup.Client.PostAsync("/api/ynab/imports/approve-all", null);

        (await InDbAsync(db => db.YnabImports.IgnoreQueryFilters().Where(i => i.Id == importId).Select(i => i.Status).SingleAsync()))
            .Should().Be("approved");
        approveAll.StatusCode.Should().Be(HttpStatusCode.OK);
        (await approveAll.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("approved").GetInt32().Should().Be(0);
        (await InDbAsync(db => db.FillUps.IgnoreQueryFilters().CountAsync(f => f.YnabTransactionId == txId))).Should().Be(1);
    }
}

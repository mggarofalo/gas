using FluentAssertions;
using GasTracker.Core.Entities;
using GasTracker.Core.Interfaces;
using GasTracker.Infrastructure.Data;
using GasTracker.Infrastructure.Repositories;
using GasTracker.Tests.Data;
using Microsoft.EntityFrameworkCore;

namespace GasTracker.Tests.Repositories;

/// <summary>
/// TryCreateAsync leans on PostgreSQL's primary key to refuse a second fill-up with the same id.
/// EF InMemory reports duplicates differently, so the real mapping is checked here.
/// </summary>
public class FillUpRepositoryPostgresTests
{
    private sealed class FixedHousehold(Guid householdId) : ICurrentHousehold
    {
        public bool IsScoped => true;
        public Guid? HouseholdId => householdId;
    }

    private sealed record Seeded(PostgresDatabase Pg, Guid HouseholdA, Guid VehicleA, Guid HouseholdB, Guid VehicleB);

    private static async Task<Seeded> SeedAsync()
    {
        var pg = await PostgresDatabase.CreateAsync();
        await using var db = pg.CreateContext();
        await db.Database.MigrateAsync();
        var a = new Household { Name = "A" };
        var b = new Household { Name = "B" };
        var vehicleA = new Vehicle { Household = a, Year = 2021, Make = "Toyota", Model = "Tacoma" };
        var vehicleB = new Vehicle { Household = b, Year = 2019, Make = "Honda", Model = "Civic" };
        db.AddRange(a, b, vehicleA, vehicleB);
        await db.SaveChangesAsync();
        return new Seeded(pg, a.Id, vehicleA.Id, b.Id, vehicleB.Id);
    }

    private static AppDbContext ScopedContext(PostgresDatabase pg, Guid householdId) => new(
        new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(pg.ConnectionString).UseSnakeCaseNamingConvention().Options,
        new FixedHousehold(householdId));

    private static FillUp MakeFillUp(Guid id, Guid vehicleId, string station = "Shell", decimal gallons = 14.5m) => new()
    {
        Id = id,
        VehicleId = vehicleId,
        Date = new DateOnly(2026, 11, 30),
        OdometerMiles = 45210,
        Gallons = gallons,
        PricePerGallon = 3.299m,
        TotalCost = 47.84m,
        StationName = station,
    };

    [PostgresFact]
    public async Task TryCreateAsync_SameIdAgain_ReturnsFalse_KeepsTheFirstRow_AndLeavesTheContextUsable()
    {
        var seeded = await SeedAsync();
        await using var pg = seeded.Pg;
        var id = Guid.NewGuid();
        await using (var first = ScopedContext(pg, seeded.HouseholdA))
            (await new FillUpRepository(first).TryCreateAsync(MakeFillUp(id, seeded.VehicleA, "First", gallons: 11.2344m))).Should().BeTrue();

        await using var db = ScopedContext(pg, seeded.HouseholdA);
        var repo = new FillUpRepository(db);

        var created = await repo.TryCreateAsync(MakeFillUp(id, seeded.VehicleA, "Second"));

        created.Should().BeFalse();
        var stored = await repo.GetByIdAsync(id);
        stored!.StationName.Should().Be("First", "the lookup must read the stored row, not hand back the rejected instance");
        stored.Gallons.Should().Be(11.234m, "PostgreSQL rounds to the column scale, which the repeat comparison allows for");
        // The push service saves on this same context next; the rejected insert must not ride along.
        await db.SaveChangesAsync();
        (await db.FillUps.CountAsync()).Should().Be(1);
    }

    [PostgresFact]
    public async Task TryCreateAsync_IdOfAnotherHouseholdsFillUp_ReturnsFalse_AndTheLookupStaysNull()
    {
        var seeded = await SeedAsync();
        await using var pg = seeded.Pg;
        var id = Guid.NewGuid();
        await using (var other = ScopedContext(pg, seeded.HouseholdB))
            (await new FillUpRepository(other).TryCreateAsync(MakeFillUp(id, seeded.VehicleB, "Theirs"))).Should().BeTrue();

        await using var db = ScopedContext(pg, seeded.HouseholdA);
        var repo = new FillUpRepository(db);

        var created = await repo.TryCreateAsync(MakeFillUp(id, seeded.VehicleA, "Mine"));

        created.Should().BeFalse();
        (await repo.GetByIdAsync(id)).Should().BeNull();
        await using var check = pg.CreateContext();
        (await check.FillUps.SingleAsync(f => f.Id == id)).VehicleId.Should().Be(seeded.VehicleB);
    }

    [PostgresFact]
    public async Task TryCreateAsync_TwoRequestsAtOnce_ExactlyOneCreatesTheRow()
    {
        var seeded = await SeedAsync();
        await using var pg = seeded.Pg;
        var id = Guid.NewGuid();

        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(async i =>
        {
            await using var db = ScopedContext(pg, seeded.HouseholdA);
            return await new FillUpRepository(db).TryCreateAsync(MakeFillUp(id, seeded.VehicleA, $"Attempt {i}"));
        }));

        results.Count(created => created).Should().Be(1);
        await using var check = pg.CreateContext();
        (await check.FillUps.CountAsync(f => f.Id == id)).Should().Be(1);
    }

    [PostgresFact]
    public async Task TryCreateAsync_AnotherUniqueViolation_StillThrows()
    {
        var seeded = await SeedAsync();
        await using var pg = seeded.Pg;
        await using var db = ScopedContext(pg, seeded.HouseholdA);
        var repo = new FillUpRepository(db);
        var first = MakeFillUp(Guid.NewGuid(), seeded.VehicleA);
        first.YnabTransactionId = "tx-1";
        await repo.TryCreateAsync(first);
        var second = MakeFillUp(Guid.NewGuid(), seeded.VehicleA);
        second.YnabTransactionId = "tx-1";

        var act = () => repo.TryCreateAsync(second);

        await act.Should().ThrowAsync<DbUpdateException>("only a duplicate id means the fill-up already exists");
    }
}

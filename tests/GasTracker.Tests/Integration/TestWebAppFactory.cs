using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using GasTracker.Core.Entities;
using GasTracker.Core.Interfaces;
using GasTracker.Infrastructure.Auth;
using GasTracker.Infrastructure.Data;
using GasTracker.Infrastructure.Paperless;
using GasTracker.Infrastructure.Repositories;
using GasTracker.Infrastructure.Storage;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.IdentityModel.Tokens;
using Moq;

namespace GasTracker.Tests.Integration;

/// <summary>
/// The real repository, plus the one thing EF InMemory does differently: a duplicate key
/// surfaces as an ArgumentException, where Npgsql raises a unique violation.
/// FillUpRepositoryPostgresTests covers the production mapping.
/// </summary>
public class InMemoryFillUpRepository(AppDbContext db) : FillUpRepository(db)
{
    public override async Task<bool> TryCreateAsync(FillUp fillUp)
    {
        try
        {
            return await base.TryCreateAsync(fillUp);
        }
        catch (ArgumentException)
        {
            Forget(fillUp);
            return false;
        }
    }
}

public class TestWebAppFactory : WebApplicationFactory<Program>
{
    public const string TestJwtKey = "ThisIsATestSigningKeyThatIsLongEnoughForHS256!";
    public const string TestJwtIssuer = "gas-api";
    public const string TestJwtAudience = "gas-app";
    public const string TestUserEmail = "test@example.com";
    public const string TestUserPassword = "Test1234!@#$";

    private readonly string _dbName = Guid.NewGuid().ToString();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");

        // Set configuration values that Program.cs reads before services are configured.
        // These must be set via UseSetting so they're available during top-level statement execution.
        var tempDpKeysDir = Path.Combine(Path.GetTempPath(), "gas-tests-dp-keys", _dbName);
        builder.UseSetting("DataProtection:KeysPath", tempDpKeysDir);
        builder.UseSetting("Jwt:Key", TestJwtKey);
        builder.UseSetting("Jwt:Issuer", TestJwtIssuer);
        builder.UseSetting("Jwt:Audience", TestJwtAudience);

        builder.ConfigureServices(services =>
        {
            // Remove ALL DbContext-related registrations so only InMemory remains.
            // This prevents the "multiple database providers" error.
            // We must remove DbContextOptions<AppDbContext> (which contains the Npgsql config)
            // and the AppDbContext registration itself, then re-add both with InMemory.
            var typesToRemove = new[]
            {
                typeof(DbContextOptions<AppDbContext>),
                typeof(DbContextOptions),
                typeof(AppDbContext),
            };
            foreach (var serviceType in typesToRemove)
            {
                var descriptors = services.Where(d => d.ServiceType == serviceType).ToList();
                foreach (var d in descriptors)
                    services.Remove(d);
            }

            // Build fresh InMemory options without any leftover Npgsql extensions
            services.AddSingleton<DbContextOptions<AppDbContext>>(_ =>
            {
                var optionsBuilder = new DbContextOptionsBuilder<AppDbContext>();
                optionsBuilder.UseInMemoryDatabase(_dbName);
                return optionsBuilder.Options;
            });
            services.AddScoped<AppDbContext>();

            // EF InMemory reports a duplicate key differently from PostgreSQL.
            services.RemoveAll<IFillUpRepository>();
            services.AddScoped<IFillUpRepository, InMemoryFillUpRepository>();

            // Replace IReceiptStore with a mock
            services.RemoveAll<IReceiptStore>();
            var mockReceiptStore = new Mock<IReceiptStore>();
            mockReceiptStore.Setup(r => r.EnsureBucketExistsAsync()).Returns(Task.CompletedTask);
            mockReceiptStore.Setup(r => r.UploadAsync(It.IsAny<Guid>(), It.IsAny<Guid>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<Stream>()))
                .ReturnsAsync("test/receipt/path.jpg");
            mockReceiptStore.Setup(r => r.DownloadAsync(It.IsAny<string>()))
                .ReturnsAsync(() => new MemoryStream()); // a fresh stream each time: the response disposes it
            mockReceiptStore.Setup(r => r.DeleteAsync(It.IsAny<string>()))
                .Returns(Task.CompletedTask);
            mockReceiptStore.Setup(r => r.GetPresignedUrlAsync(It.IsAny<string>(), It.IsAny<TimeSpan>()))
                .ReturnsAsync("https://example.com/receipt");
            services.AddSingleton(mockReceiptStore.Object);

            // Replace IYnabClient with a mock
            services.RemoveAll<IYnabClient>();
            var mockYnabClient = new Mock<IYnabClient>();
            services.AddSingleton(mockYnabClient.Object);

            // Replace IPaperlessClient with a mock
            services.RemoveAll<IPaperlessClient>();
            var mockPaperlessClient = new Mock<IPaperlessClient>();
            mockPaperlessClient.Setup(p => p.IsHealthyAsync()).ReturnsAsync(true);
            services.AddSingleton(mockPaperlessClient.Object);

            // Remove PaperlessSyncService hosted service (accesses external systems)
            var paperlessSyncDescriptor = services
                .Where(d => d.ImplementationType == typeof(PaperlessSyncService))
                .ToList();
            foreach (var d in paperlessSyncDescriptor)
                services.Remove(d);

            // Remove S3HealthCheck (requires real S3 storage connection)
            var healthCheckDescriptors = services
                .Where(d => d.ServiceType == typeof(S3HealthCheck)
                         || (d.ImplementationType == typeof(S3HealthCheck)))
                .ToList();
            foreach (var d in healthCheckDescriptors)
                services.Remove(d);

            // AddCheck<S3HealthCheck> also registers the check in the health
            // check options (created via ActivatorUtilities), so removing the DI
            // descriptors above isn't enough — drop the registration itself or
            // /health times out against a nonexistent S3 storage and returns 503.
            services.Configure<Microsoft.Extensions.Diagnostics.HealthChecks.HealthCheckServiceOptions>(opts =>
            {
                var storage = opts.Registrations.FirstOrDefault(r => r.Name == "s3");
                if (storage is not null)
                    opts.Registrations.Remove(storage);
            });

            // Configure JWT with test keys
            services.Configure<JwtOptions>(opts =>
            {
                opts.Key = TestJwtKey;
                opts.Issuer = TestJwtIssuer;
                opts.Audience = TestJwtAudience;
                opts.AccessTokenExpiryMinutes = 60;
                opts.RefreshTokenExpiryDays = 30;
            });

            // Override S3 storage options so the health check factory doesn't blow up
            services.Configure<S3Options>(opts =>
            {
                opts.Endpoint = "localhost:9000";
                opts.AccessKey = "test";
                opts.SecretKey = "test";
                opts.BucketName = "test";
                opts.UseSSL = false;
            });
        });

        // JWT is configured via UseSetting above, so Program.cs reads the test key.
        // No need to re-register the Bearer scheme — that would cause a duplicate error.
    }

    /// <summary>
    /// All seeded users share one household, mirroring today's single-household deployment.
    /// </summary>
    private static async Task<Guid> EnsureTestHouseholdAsync(AppDbContext db)
    {
        var household = await db.Households.FirstOrDefaultAsync();
        if (household is null)
        {
            household = new Household { Name = "Test Household" };
            db.Households.Add(household);
            await db.SaveChangesAsync();
        }
        return household.Id;
    }

    /// <summary>
    /// Seeds a test user with known credentials and returns the user.
    /// </summary>
    public async Task<ApplicationUser> SeedTestUserAsync()
    {
        using var scope = Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var householdId = await EnsureTestHouseholdAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>());

        var existing = await userManager.FindByEmailAsync(TestUserEmail);
        if (existing is not null)
            return existing;

        var user = new ApplicationUser
        {
            UserName = TestUserEmail,
            Email = TestUserEmail,
            EmailConfirmed = true,
            FirstName = "Test",
            LastName = "User",
            MustResetPassword = false,
            CreatedAt = DateTimeOffset.UtcNow,
            HouseholdId = householdId,
            HouseholdRole = HouseholdRole.Owner,
        };

        var result = await userManager.CreateAsync(user, TestUserPassword);
        if (!result.Succeeded)
            throw new InvalidOperationException($"Failed to seed test user: {string.Join(", ", result.Errors.Select(e => e.Description))}");

        return user;
    }

    /// <summary>
    /// Seeds a unique user with the given email and password. Use for tests that modify user state
    /// (e.g., change password) to avoid polluting the shared test user.
    /// </summary>
    public async Task<ApplicationUser> SeedUserAsync(string email, string password)
    {
        using var scope = Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var householdId = await EnsureTestHouseholdAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>());

        var existing = await userManager.FindByEmailAsync(email);
        if (existing is not null)
            return existing;

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FirstName = "Test",
            LastName = "User",
            MustResetPassword = false,
            CreatedAt = DateTimeOffset.UtcNow,
            HouseholdId = householdId,
            HouseholdRole = HouseholdRole.Owner,
        };

        var result = await userManager.CreateAsync(user, password);
        if (!result.Succeeded)
            throw new InvalidOperationException($"Failed to seed user: {string.Join(", ", result.Errors.Select(e => e.Description))}");

        return user;
    }

    /// <summary>
    /// Creates a household with its own Owner and returns a client signed in as that Owner.
    /// </summary>
    public async Task<(HttpClient Client, Guid HouseholdId)> CreateClientInNewHouseholdAsync(string name)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var household = new Household { Name = name };
        db.Households.Add(household);
        await db.SaveChangesAsync();

        var email = $"{name}-{Guid.NewGuid():N}@example.com";
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            CreatedAt = DateTimeOffset.UtcNow,
            HouseholdId = household.Id,
            HouseholdRole = HouseholdRole.Owner,
        };
        var result = await userManager.CreateAsync(user, TestUserPassword);
        if (!result.Succeeded)
            throw new InvalidOperationException($"Failed to seed household user: {string.Join(", ", result.Errors.Select(e => e.Description))}");

        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", GenerateTestToken(user));
        return (client, household.Id);
    }

    /// <summary>
    /// Generates a valid JWT access token for the given user, carrying the household claim
    /// that TokenService issues unless <paramref name="includeHousehold"/> is false.
    /// </summary>
    public string GenerateTestToken(ApplicationUser user, bool includeHousehold = true)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id),
            new(JwtRegisteredClaimNames.Email, user.Email!),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new("must_reset_password", user.MustResetPassword.ToString().ToLowerInvariant()),
        };
        if (includeHousehold)
            claims.Add(new(HouseholdClaimTypes.HouseholdId, user.HouseholdId.ToString()));

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(TestJwtKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: TestJwtIssuer,
            audience: TestJwtAudience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    /// <summary>
    /// Creates an HttpClient with a valid Authorization header for the test user.
    /// </summary>
    public async Task<HttpClient> CreateAuthenticatedClientAsync()
    {
        var user = await SeedTestUserAsync();
        var token = GenerateTestToken(user);
        var client = CreateClient();
        client.DefaultRequestHeaders.Authorization =
            new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
        return client;
    }
}

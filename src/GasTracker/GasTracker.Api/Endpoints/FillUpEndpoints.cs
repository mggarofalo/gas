using FluentValidation;
using GasTracker.Core.DTOs;
using GasTracker.Core.Entities;
using GasTracker.Core.Interfaces;
using GasTracker.Infrastructure.Ynab;

namespace GasTracker.Api.Endpoints;

using static Mappings;

public static class FillUpEndpoints
{
    private static readonly HashSet<string> AllowedContentTypes =
        ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    private const long MaxReceiptSize = 10 * 1024 * 1024;

    public static void MapFillUpEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/fill-ups").WithTags("FillUps").RequireAuthorization();

        group.MapGet("/", async (
            IFillUpRepository repo,
            Guid? vehicleId, DateOnly? startDate, DateOnly? endDate,
            int? page, int? pageSize, string? sortBy, string? sortDir) =>
        {
            var p = page ?? 1;
            var ps = Math.Clamp(pageSize ?? 25, 1, 100);
            var (items, totalCount) = await repo.ListAsync(vehicleId, startDate, endDate, p, ps, sortBy ?? "date", sortDir ?? "desc");

            var dtos = new List<FillUpDto>();
            foreach (var f in items)
            {
                var tripMiles = await repo.GetTripMilesAsync(f);
                dtos.Add(f.ToDto(tripMiles));
            }

            return Results.Ok(new FillUpPageDto(dtos, p, ps, totalCount));
        });

        group.MapGet("/{id:guid}", async (Guid id, IFillUpRepository repo) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();
            var tripMiles = await repo.GetTripMilesAsync(fillUp);
            return Results.Ok(fillUp.ToDto(tripMiles));
        });

        group.MapPost("/", async (HttpRequest request, IFillUpRepository repo, IVehicleRepository vehicleRepo, IReceiptStore receiptStore, IValidator<CreateFillUpRequest> validator, YnabPushSyncService ynabSync) =>
        {
            var form = await request.ReadFormAsync();

            // A client-chosen id makes the create repeatable: see the collision handling below.
            Guid? clientId = null;
            if (form.TryGetValue("id", out var rawId))
            {
                if (!Guid.TryParse(rawId.ToString(), out var parsedId) || parsedId == Guid.Empty)
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["id"] = ["Id must be a non-empty GUID"] });
                clientId = parsedId;
            }

            var req = new CreateFillUpRequest(
                VehicleId: Guid.Parse(form["vehicleId"].ToString()),
                Date: form["date"].ToString(),
                OdometerMiles: int.Parse(form["odometerMiles"].ToString()),
                Gallons: decimal.Parse(form["gallons"].ToString()),
                PricePerGallon: decimal.Parse(form["pricePerGallon"].ToString()),
                TotalCost: form.ContainsKey("totalCost") && !string.IsNullOrEmpty(form["totalCost"].ToString()) ? decimal.Parse(form["totalCost"].ToString()) : null,
                OctaneRating: form.TryGetValue("octaneRating", out var octane) && !string.IsNullOrEmpty(octane.ToString()) ? short.Parse(octane.ToString()) : null,
                StationName: form["stationName"].ToString(),
                StationAddress: form.TryGetValue("stationAddress", out var addr) ? addr.ToString() : null,
                Latitude: form.TryGetValue("latitude", out var lat) && !string.IsNullOrEmpty(lat.ToString()) ? decimal.Parse(lat.ToString()) : null,
                Longitude: form.TryGetValue("longitude", out var lng) && !string.IsNullOrEmpty(lng.ToString()) ? decimal.Parse(lng.ToString()) : null,
                Notes: form.TryGetValue("notes", out var notes) ? notes.ToString() : null);

            var validation = await validator.ValidateAsync(req);
            if (!validation.IsValid)
                return Results.ValidationProblem(validation.ToDictionary());

            var vehicle = await vehicleRepo.GetByIdAsync(req.VehicleId);
            if (vehicle is null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["vehicleId"] = ["Vehicle not found"] });

            // Checked before the insert, so a rejected receipt leaves no fill-up behind that a
            // repeated create would then report as saved without it ever reaching YNAB.
            var receipt = form.Files.GetFile("receipt");
            if (receipt is not null && ValidateReceipt(receipt) is { } receiptError)
                return receiptError;

            var fillUp = new FillUp
            {
                VehicleId = req.VehicleId,
                Date = DateOnly.Parse(req.Date),
                OdometerMiles = req.OdometerMiles,
                Gallons = req.Gallons,
                PricePerGallon = req.PricePerGallon,
                TotalCost = req.TotalCost ?? Math.Round(req.Gallons * req.PricePerGallon, 2),
                OctaneRating = req.OctaneRating ?? vehicle.OctaneRating,
                StationName = req.StationName,
                StationAddress = req.StationAddress,
                Latitude = req.Latitude,
                Longitude = req.Longitude,
                Notes = req.Notes,
                YnabAccountId = form.TryGetValue("ynabAccountId", out var yAccId) && !string.IsNullOrEmpty(yAccId.ToString()) ? yAccId.ToString() : null,
                YnabAccountName = form.TryGetValue("ynabAccountName", out var yAccName) && !string.IsNullOrEmpty(yAccName.ToString()) ? yAccName.ToString() : null,
                YnabCategoryId = form.TryGetValue("ynabCategoryId", out var yCatId) && !string.IsNullOrEmpty(yCatId.ToString()) ? yCatId.ToString() : null,
                YnabCategoryName = form.TryGetValue("ynabCategoryName", out var yCatName) && !string.IsNullOrEmpty(yCatName.ToString()) ? yCatName.ToString() : null,
            };

            // An unset id is generated on insert; Guid.Empty was rejected above for that reason.
            if (clientId is { } id)
                fillUp.Id = id;

            // The insert decides whether this is a repeat. The primary key rejects a second row
            // even while the first request is still inside the YNAB push below, which a lookup
            // before the insert could not guarantee.
            if (!await repo.TryCreateAsync(fillUp))
            {
                // Filtered by household: null means the id belongs to a fill-up the caller cannot see.
                var existing = await repo.GetByIdAsync(fillUp.Id);
                if (existing is null || !IsSameFillUp(existing, fillUp))
                    return Results.Conflict(new { error = IdConflictMessage });

                return Results.Ok(existing.ToDto(await repo.GetTripMilesAsync(existing)));
            }
            fillUp.Vehicle = vehicle;

            if (receipt is not null)
            {
                using var stream = receipt.OpenReadStream();
                fillUp.ReceiptPath = await receiptStore.UploadAsync(
                    fillUp.VehicleId, fillUp.Id, receipt.FileName, receipt.ContentType, stream);
                fillUp.PaperlessSyncStatus = "pending";
                await repo.UpdateAsync(fillUp);
            }

            // YNAB sync — awaited inline but wrapped in try/catch so it never fails the fill-up
            await ynabSync.PushAsync(fillUp);

            var tripMiles = await repo.GetTripMilesAsync(fillUp);
            return Results.Created($"/api/fill-ups/{fillUp.Id}", fillUp.ToDto(tripMiles));
        }).DisableAntiforgery();

        group.MapPost("/{id:guid}/ynab-sync", async (Guid id, IFillUpRepository repo, YnabPushSyncService ynabSync) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();

            await ynabSync.PushAsync(fillUp);
            return Results.Ok(new { fillUp.YnabSyncStatus, fillUp.YnabTransactionId, fillUp.YnabSyncError });
        });

        group.MapPut("/{id:guid}", async (Guid id, HttpRequest request, IFillUpRepository repo, IVehicleRepository vehicleRepo, IReceiptStore receiptStore, ILoggerFactory loggerFactory) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();

            var form = await request.ReadFormAsync();

            if (form.ContainsKey("vehicleId"))
            {
                // The vehicle repository only sees the caller's household.
                var vehicle = Guid.TryParse(form["vehicleId"].ToString(), out var vehicleId)
                    ? await vehicleRepo.GetByIdAsync(vehicleId)
                    : null;
                if (vehicle is null)
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["vehicleId"] = ["Vehicle not found"] });
                fillUp.VehicleId = vehicle.Id;
                fillUp.Vehicle = vehicle;
            }

            if (form.ContainsKey("date")) fillUp.Date = DateOnly.Parse(form["date"].ToString());
            if (form.ContainsKey("odometerMiles")) fillUp.OdometerMiles = int.Parse(form["odometerMiles"].ToString());
            if (form.ContainsKey("gallons")) fillUp.Gallons = decimal.Parse(form["gallons"].ToString());
            if (form.ContainsKey("pricePerGallon")) fillUp.PricePerGallon = decimal.Parse(form["pricePerGallon"].ToString());
            if (form.ContainsKey("totalCost")) fillUp.TotalCost = decimal.Parse(form["totalCost"].ToString());
            if (form.ContainsKey("stationName")) fillUp.StationName = form["stationName"].ToString();
            if (form.ContainsKey("stationAddress")) fillUp.StationAddress = form["stationAddress"].ToString();
            if (form.ContainsKey("latitude") && !string.IsNullOrEmpty(form["latitude"].ToString())) fillUp.Latitude = decimal.Parse(form["latitude"].ToString());
            if (form.ContainsKey("longitude") && !string.IsNullOrEmpty(form["longitude"].ToString())) fillUp.Longitude = decimal.Parse(form["longitude"].ToString());
            if (form.ContainsKey("notes")) fillUp.Notes = form["notes"].ToString();
            if (form.ContainsKey("octaneRating") && !string.IsNullOrEmpty(form["octaneRating"].ToString())) fillUp.OctaneRating = short.Parse(form["octaneRating"].ToString());
            if (form.ContainsKey("ynabAccountId")) fillUp.YnabAccountId = string.IsNullOrEmpty(form["ynabAccountId"].ToString()) ? null : form["ynabAccountId"].ToString();
            if (form.ContainsKey("ynabAccountName")) fillUp.YnabAccountName = string.IsNullOrEmpty(form["ynabAccountName"].ToString()) ? null : form["ynabAccountName"].ToString();

            var oldPath = fillUp.ReceiptPath;
            var receipt = form.Files.GetFile("receipt");
            if (receipt is not null)
            {
                var receiptError = ValidateReceipt(receipt);
                if (receiptError is not null) return receiptError;

                // Upload and save the replacement before cleaning up the old object.
                using var stream = receipt.OpenReadStream();
                fillUp.ReceiptPath = await receiptStore.UploadAsync(
                    fillUp.VehicleId, fillUp.Id, receipt.FileName, receipt.ContentType, stream);
                fillUp.PaperlessSyncStatus = "pending";
                fillUp.PaperlessSyncAttempts = 0;
                fillUp.PaperlessSyncError = null;
            }

            await repo.UpdateAsync(fillUp);
            if (receipt is not null)
                await DeleteReplacedReceiptAsync(oldPath, fillUp.ReceiptPath!, receiptStore, loggerFactory);

            var tripMiles = await repo.GetTripMilesAsync(fillUp);
            return Results.Ok(fillUp.ToDto(tripMiles));
        }).DisableAntiforgery();

        group.MapPut("/{id:guid}/receipt", async (Guid id, HttpRequest request, IFillUpRepository repo, IReceiptStore receiptStore, ILoggerFactory loggerFactory) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();

            var form = await request.ReadFormAsync();
            var receipt = form.Files.GetFile("receipt");
            if (receipt is null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["receipt"] = ["A receipt file is required"] });

            var receiptError = ValidateReceipt(receipt);
            if (receiptError is not null) return receiptError;

            // Upload first, persist, then delete the old object: an orphaned blob
            // on failure is recoverable; a DB pointer to a deleted object is not.
            var oldPath = fillUp.ReceiptPath;

            using var stream = receipt.OpenReadStream();
            fillUp.ReceiptPath = await receiptStore.UploadAsync(
                fillUp.VehicleId, fillUp.Id, receipt.FileName, receipt.ContentType, stream);
            fillUp.PaperlessSyncStatus = "pending";
            fillUp.PaperlessSyncAttempts = 0;
            fillUp.PaperlessSyncError = null;

            await repo.UpdateAsync(fillUp);

            await DeleteReplacedReceiptAsync(oldPath, fillUp.ReceiptPath, receiptStore, loggerFactory);

            var tripMiles = await repo.GetTripMilesAsync(fillUp);
            return Results.Ok(fillUp.ToDto(tripMiles));
        }).DisableAntiforgery();

        group.MapDelete("/{id:guid}", async (Guid id, IFillUpRepository repo, IReceiptStore receiptStore) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();

            if (fillUp.ReceiptPath is not null)
                await receiptStore.DeleteAsync(fillUp.ReceiptPath);

            await repo.DeleteAsync(fillUp);
            return Results.NoContent();
        });

        group.MapGet("/{id:guid}/receipt", async (Guid id, IFillUpRepository repo, IReceiptStore receiptStore) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp?.ReceiptPath is null) return Results.NotFound();

            var stream = await receiptStore.DownloadAsync(fillUp.ReceiptPath);
            var fileName = Path.GetFileName(fillUp.ReceiptPath);
            var contentType = GetContentTypeFromExtension(fileName);
            return Results.File(stream, contentType, fileName, enableRangeProcessing: true);
        });

        group.MapPost("/{id:guid}/resync", async (Guid id, IFillUpRepository repo) =>
        {
            var fillUp = await repo.GetByIdAsync(id);
            if (fillUp is null) return Results.NotFound();
            if (fillUp.ReceiptPath is null)
                return Results.BadRequest(new { error = "No receipt attached" });
            fillUp.PaperlessSyncStatus = "pending";
            fillUp.PaperlessSyncAttempts = 0;
            fillUp.PaperlessSyncError = null;
            await repo.UpdateAsync(fillUp);
            return Results.NoContent();
        });
    }

    private static async Task DeleteReplacedReceiptAsync(
        string? oldPath, string newPath, IReceiptStore receiptStore, ILoggerFactory loggerFactory)
    {
        // Same filename produces the same object key (overwritten in place).
        if (oldPath is null || oldPath == newPath) return;

        try
        {
            await receiptStore.DeleteAsync(oldPath);
        }
        catch (Exception ex)
        {
            // The replacement is already saved; cleanup must not fail the update.
            loggerFactory.CreateLogger(typeof(FillUpEndpoints).FullName!)
                .LogWarning(ex, "Could not delete replaced receipt {ReceiptPath}", oldPath);
        }
    }

    private const string IdConflictMessage =
        "A fill-up with this id already exists with different details. If you already saved this fill-up, edit it from the fill-up list.";

    /// <summary>
    /// Whether a repeated create carries the fill-up that is already stored. Only the fields that
    /// identify the purchase and its amount are compared; the request's decimals are rounded to the
    /// column scales (FillUpConfiguration) because the stored row already has been.
    /// </summary>
    private static bool IsSameFillUp(FillUp stored, FillUp requested)
    {
        static bool Same(decimal a, decimal b, int scale) =>
            Math.Round(a, scale, MidpointRounding.AwayFromZero) == Math.Round(b, scale, MidpointRounding.AwayFromZero);

        return stored.VehicleId == requested.VehicleId
            && stored.Date == requested.Date
            && stored.OdometerMiles == requested.OdometerMiles
            && Same(stored.Gallons, requested.Gallons, 3)
            && Same(stored.PricePerGallon, requested.PricePerGallon, 3)
            && Same(stored.TotalCost, requested.TotalCost, 2);
    }

    private static IResult? ValidateReceipt(IFormFile receipt)
    {
        if (receipt.Length > MaxReceiptSize)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["receipt"] = ["File exceeds 10 MB limit"] });
        if (!AllowedContentTypes.Contains(receipt.ContentType))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["receipt"] = [$"File type {receipt.ContentType} not allowed"] });
        return null;
    }

    private static string GetContentTypeFromExtension(string fileName) =>
        Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".pdf" => "application/pdf",
            _ => "application/octet-stream",
        };

}

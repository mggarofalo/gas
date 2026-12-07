import { useId, useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { apiFetch } from "@/lib/api";
import type { FillUp, Vehicle, StationSuggestion } from "@/lib/types";
import { useToast } from "@/components/Toast";
import CurrencyInput from "@/components/CurrencyInput";
import Spinner from "@/components/Spinner";
import { uploadReceiptInBackground } from "@/lib/receiptUpload";
import { getCurrentPosition } from "@/lib/geolocation";

const editFillUpSchema = z.object({
  vehicleId: z.string().min(1, "Vehicle is required"),
  date: z.string().min(1, "Date is required"),
  odometerMiles: z.number({ error: "Odometer is required" }).positive("Must be positive"),
  totalPrice: z.string().min(1, "Total price is required"),
  pricePerGallon: z.string().min(1, "Price is required"),
  octaneRating: z.number().nullable().optional(),
  stationName: z.string().min(1, "Station name is required"),
  stationAddress: z.string().nullable().optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  notes: z.string().nullable().optional(),
});

type EditFillUpFormData = z.infer<typeof editFillUpSchema>;

export default function EditFillUp() {
  const formId = useId();
  const { fillUpId } = useParams({ strict: false }) as { fillUpId: string };
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [stationQuery, setStationQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsRemembered, setGpsRemembered] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const { data: fillUp, isLoading } = useQuery({
    queryKey: ["fill-up", fillUpId],
    queryFn: () => apiFetch<FillUp>(`/api/fill-ups/${fillUpId}`),
  });

  // All vehicles, so a fill-up on a deactivated vehicle still shows it.
  const { data: allVehicles } = useQuery({
    queryKey: ["vehicles", "all"],
    queryFn: () => apiFetch<Vehicle[]>("/api/vehicles?active=false"),
  });
  const vehicles = useMemo(
    () => allVehicles?.filter((v) => v.isActive || v.id === fillUp?.vehicleId),
    [allVehicles, fillUp?.vehicleId],
  );

  const { data: stationSuggestions } = useQuery({
    queryKey: ["station-suggestions", stationQuery],
    queryFn: () =>
      apiFetch<StationSuggestion[]>(
        `/api/stations/search?q=${encodeURIComponent(stationQuery)}`
      ),
    enabled: stationQuery.length >= 2,
  });

  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditFillUpFormData>({
    resolver: standardSchemaResolver(editFillUpSchema),
  });

  // Populate the form once the fill-up and the vehicle options have loaded,
  // so the select shows the fill-up's vehicle.
  useEffect(() => {
    if (fillUp && vehicles) {
      reset({
        vehicleId: fillUp.vehicleId,
        date: fillUp.date.split("T")[0],
        odometerMiles: fillUp.odometerMiles,
        totalPrice: fillUp.totalCost.toFixed(2),
        pricePerGallon: fillUp.pricePerGallon.toString(),
        octaneRating: fillUp.octaneRating,
        stationName: fillUp.stationName,
        stationAddress: fillUp.stationAddress,
        latitude: fillUp.latitude,
        longitude: fillUp.longitude,
        notes: fillUp.notes,
      });
    }
  }, [fillUp, vehicles, reset]);

  const latitude = watch("latitude");
  const longitude = watch("longitude");

  // Gallons follow from total ÷ price, as on the new form. Untouched totals keep
  // the stored gallons, which may be exact (for example from a YNAB memo).
  const watchedTotalPrice = watch("totalPrice");
  const watchedPricePerGallon = watch("pricePerGallon");
  const totalsChanged =
    fillUp != null &&
    (parseFloat(watchedTotalPrice) !== fillUp.totalCost ||
      parseFloat(watchedPricePerGallon) !== fillUp.pricePerGallon);
  const displayedGallons = useMemo(() => {
    if (!fillUp) return null;
    if (!totalsChanged) return fillUp.gallons;
    return gallonsFor(watchedTotalPrice, watchedPricePerGallon);
  }, [fillUp, totalsChanged, watchedTotalPrice, watchedPricePerGallon]);

  const updateMutation = useMutation({
    mutationFn: async (data: EditFillUpFormData) => {
      // The API reads multipart form data, not JSON (see FillUpEndpoints PUT)
      const formData = new FormData();
      formData.append("vehicleId", data.vehicleId);
      formData.append("date", data.date);
      formData.append("odometerMiles", data.odometerMiles.toString());
      const totalCost = parseFloat(data.totalPrice);
      const ppg = parseFloat(data.pricePerGallon);
      if (fillUp && (totalCost !== fillUp.totalCost || ppg !== fillUp.pricePerGallon)) {
        formData.append("totalCost", totalCost.toString());
        formData.append("pricePerGallon", ppg.toString());
        const gallons = gallonsFor(data.totalPrice, data.pricePerGallon);
        if (gallons != null) formData.append("gallons", gallons.toString());
      }
      formData.append("stationName", data.stationName);
      formData.append("stationAddress", data.stationAddress ?? "");
      formData.append("notes", data.notes ?? "");
      if (data.octaneRating != null)
        formData.append("octaneRating", data.octaneRating.toString());
      if (data.latitude != null)
        formData.append("latitude", data.latitude.toString());
      if (data.longitude != null)
        formData.append("longitude", data.longitude.toString());

      return apiFetch<FillUp>(`/api/fill-ups/${fillUpId}`, {
        method: "PUT",
        body: formData,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fill-ups"] });
      queryClient.invalidateQueries({ queryKey: ["fill-up", fillUpId] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });

      if (receiptFile) {
        toast("Fill-up updated — uploading receipt in background", "success");
        uploadReceiptInBackground(fillUpId, receiptFile, {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["fill-ups"] });
            queryClient.invalidateQueries({ queryKey: ["fill-up", fillUpId] });
            toast("Receipt uploaded", "success");
          },
          onFailure: (err) => {
            toast(
              `Receipt upload failed: ${err.message}. You can re-attach it from the fill-up's edit page.`,
              "error",
              10000
            );
          },
        });
      } else {
        toast("Fill-up updated", "success");
      }

      navigate({ to: "/fill-ups/$fillUpId", params: { fillUpId } });
    },
    onError: (err) => {
      toast(err instanceof Error ? err.message : "Failed to update fill-up", "error");
    },
  });

  const applyPosition = useCallback(
    async (forceFresh: boolean) => {
      setGpsLoading(true);
      try {
        const pos = await getCurrentPosition({ forceFresh });
        setValue("latitude", pos.latitude);
        setValue("longitude", pos.longitude);
        setGpsRemembered(pos.remembered);
      } catch (err) {
        toast(
          `GPS error: ${err instanceof Error ? err.message : "Unable to get location"}`,
          "error"
        );
      } finally {
        setGpsLoading(false);
      }
    },
    [setValue, toast]
  );

  if (isLoading) return <Spinner className="mt-20" />;
  if (!fillUp) return <p className="mt-10 text-center text-gray-500 dark:text-gray-400">Fill-up not found.</p>;

  const inputClass =
    "w-full min-w-0 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/30 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Edit Fill-Up</h1>

      <form
        onSubmit={handleSubmit((data) => updateMutation.mutate(data))}
        className="space-y-6 rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30"
      >
        {/* Vehicle + Date */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-vehicleId`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Vehicle</label>
            <select id={`${formId}-vehicleId`} {...register("vehicleId")} className={inputClass}>
              <option value="">Select vehicle...</option>
              {vehicles?.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            {errors.vehicleId && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.vehicleId.message}</p>
            )}
          </div>
          <div>
            <label htmlFor={`${formId}-date`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Date</label>
            <input id={`${formId}-date`} type="date" {...register("date")} className={inputClass} />
            {errors.date && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.date.message}</p>
            )}
          </div>
        </div>

        {/* Odometer + Octane */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${formId}-odometerMiles`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Odometer (miles)</label>
            <Controller
              name="odometerMiles"
              control={control}
              render={({ field }) => (
                <CurrencyInput
                  id={`${formId}-odometerMiles`}
                  value={Number.isFinite(field.value) ? String(field.value) : ""}
                  onChange={(v) => field.onChange(v === "" ? undefined : Number(v))}
                  decimals={0}
                  placeholder="0"
                  className={inputClass}
                />
              )}
            />
            {errors.odometerMiles && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.odometerMiles.message}</p>
            )}
          </div>
          <div>
            <label htmlFor={`${formId}-octaneRating`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Octane Rating</label>
            <input
              id={`${formId}-octaneRating`}
              type="number"
              step="1"
              inputMode="numeric"
              {...register("octaneRating", { valueAsNumber: true })}
              className={inputClass}
            />
          </div>
        </div>

        {/* Total, price and calculated gallons */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${formId}-totalPrice`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Total Price</label>
            <Controller
              name="totalPrice"
              control={control}
              render={({ field }) => (
                <CurrencyInput
                  id={`${formId}-totalPrice`}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  decimals={2}
                  placeholder="0.00"
                  className={inputClass}
                />
              )}
            />
            {errors.totalPrice && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.totalPrice.message}</p>
            )}
          </div>
          <div>
            <label htmlFor={`${formId}-pricePerGallon`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Price per Gallon</label>
            <Controller
              name="pricePerGallon"
              control={control}
              render={({ field }) => (
                <CurrencyInput
                  id={`${formId}-pricePerGallon`}
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  decimals={3}
                  placeholder="0.000"
                  className={inputClass}
                />
              )}
            />
            {errors.pricePerGallon && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.pricePerGallon.message}</p>
            )}
          </div>
          <div>
            <label htmlFor={`${formId}-gallons`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Gallons</label>
            <output id={`${formId}-gallons`} className="flex h-[38px] items-center rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-3 text-sm text-gray-600 dark:text-gray-400">
              {displayedGallons != null ? displayedGallons.toFixed(3) : "--"}
            </output>
            <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">Calculated</p>
          </div>
        </div>

        {/* Station */}
        <div className="relative">
          <label htmlFor={`${formId}-stationName`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Station Name</label>
          <input
            id={`${formId}-stationName`}
            {...register("stationName")}
            autoComplete="off"
            onChange={(e) => {
              register("stationName").onChange(e);
              setStationQuery(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            className={inputClass}
          />
          {errors.stationName && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.stationName.message}</p>
          )}

          {showSuggestions && stationSuggestions && stationSuggestions.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 shadow-lg dark:shadow-gray-900/30">
              {stationSuggestions.map((s) => (
                <button
                  key={s.stationName}
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-600"
                  onMouseDown={() => {
                    setValue("stationName", s.stationName);
                    setShowSuggestions(false);
                  }}
                >
                  <span className="font-medium">{s.stationName}</span>
                  <span className="ml-2 text-gray-400 dark:text-gray-500">{s.visitCount} visits</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Station address */}
        <div>
          <label htmlFor={`${formId}-stationAddress`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            Station Address (optional)
          </label>
          <input id={`${formId}-stationAddress`} {...register("stationAddress")} className={inputClass} />
        </div>

        {/* GPS */}
        <fieldset className="min-w-0">
          <legend className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">GPS Location</legend>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => applyPosition(false)}
              disabled={gpsLoading}
              className="rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
            >
              {gpsLoading ? "Getting location..." : "Use Current Location"}
            </button>
            {latitude != null && longitude != null && (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </span>
            )}
            {gpsRemembered && (
              <button
                type="button"
                onClick={() => applyPosition(true)}
                disabled={gpsLoading}
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
              >
                Remembered &mdash; refresh
              </button>
            )}
          </div>
        </fieldset>

        {/* Receipt */}
        <div>
          <label
            htmlFor={`${formId}-receipt`}
            className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Receipt (optional)
          </label>
          <input
            id={`${formId}-receipt`}
            type="file"
            accept="image/*,.pdf"
            aria-describedby={receiptFile || fillUp.receiptUrl ? `${formId}-receipt-hint` : undefined}
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
            className="w-full text-sm text-gray-500 dark:text-gray-400 file:mr-4 file:rounded-lg file:border-0 file:bg-blue-50 dark:file:bg-blue-900/30 file:px-4 file:py-2 file:text-sm file:font-medium file:text-blue-700 dark:file:text-blue-400 hover:file:bg-blue-100 dark:hover:file:bg-blue-900/50"
          />
          {receiptFile ? (
            <p id={`${formId}-receipt-hint`} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {receiptFile.name}
            </p>
          ) : fillUp.receiptUrl ? (
            <p id={`${formId}-receipt-hint`} className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              A receipt is already attached — uploading a new one replaces it.
            </p>
          ) : null}
        </div>

        {/* Notes */}
        <div>
          <label htmlFor={`${formId}-notes`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Notes (optional)</label>
          <textarea id={`${formId}-notes`} {...register("notes")} rows={3} className={inputClass} />
        </div>

        {/* Submit */}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() =>
              navigate({ to: "/fill-ups/$fillUpId", params: { fillUpId } })
            }
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || updateMutation.isPending}
            className="rounded-lg bg-blue-600 dark:bg-blue-500 px-4 py-2 text-sm font-medium text-white shadow-sm dark:shadow-gray-900/30 hover:bg-blue-700 dark:hover:bg-blue-600 disabled:opacity-50"
          >
            {updateMutation.isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Gallons from a total price and a price per gallon, to 3 decimal places. */
function gallonsFor(totalPrice: string, pricePerGallon: string): number | null {
  const total = parseFloat(totalPrice);
  const ppg = parseFloat(pricePerGallon);
  if (!total || !ppg) return null;
  return Math.round((total / ppg) * 1000) / 1000;
}

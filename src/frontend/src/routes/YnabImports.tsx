import { useId, useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { standardSchemaResolver } from "@hookform/resolvers/standard-schema";
import { apiFetch, errorMessage } from "@/lib/api";
import { invalidateFillUpData, queryKeys } from "@/lib/queryKeys";
import { usePendingVariables } from "@/lib/usePendingVariables";
import { formatDateOnly } from "@/lib/date";
import type { YnabImportPage, YnabImport, Vehicle } from "@/lib/types";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import SlowPendingNotice from "@/components/SlowPendingNotice";
import { useToast } from "@/components/Toast";
import QueryState from "@/components/QueryState";
import EmptyState from "@/components/EmptyState";
import CurrencyInput from "@/components/CurrencyInput";

const editImportSchema = z.object({
  gallons: z.string().nullable().optional(),
  pricePerGallon: z.string().nullable().optional(),
  octaneRating: z.number().nullable().optional(),
  odometerMiles: z.number().nullable().optional(),
  vehicleId: z.string().nullable().optional(),
});

type EditImportFormData = z.infer<typeof editImportSchema>;

const APPROVE_KEY = ["ynab-import-approve"];
const DISMISS_KEY = ["ynab-import-dismiss"];

export default function YnabImports() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("pending");
  const approving = usePendingVariables<string>(APPROVE_KEY);
  const dismissing = usePendingVariables<string>(DISMISS_KEY);
  const pageSize = 20;

  const params = new URLSearchParams({
    page: page.toString(),
    pageSize: pageSize.toString(),
    status: statusFilter,
  });

  const { data: vehicles } = useQuery({
    queryKey: queryKeys.vehicles,
    queryFn: () => apiFetch<Vehicle[]>("/api/vehicles"),
  });

  const importsQuery = useQuery({
    queryKey: queryKeys.ynabImportPage(page, statusFilter),
    queryFn: () => apiFetch<YnabImportPage>(`/api/ynab/imports?${params}`),
    // Keep the rows on screen while another page or tab loads.
    placeholderData: keepPreviousData,
  });

  const approveMutation = useMutation({
    mutationKey: APPROVE_KEY,
    mutationFn: (id: string) =>
      apiFetch(`/api/ynab/imports/${id}/approve`, { method: "POST" }),
    onSuccess: () => {
      toast("Import approved and fill-up created", "success");
      // Returned so the row stays pending until the list has reloaded.
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.ynabImports }),
        invalidateFillUpData(queryClient),
      ]);
    },
    onError: (err) => {
      toast(errorMessage(err, "Failed to approve"), "error");
    },
  });

  const dismissMutation = useMutation({
    mutationKey: DISMISS_KEY,
    mutationFn: (id: string) =>
      apiFetch(`/api/ynab/imports/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast("Import dismissed", "success");
      return queryClient.invalidateQueries({ queryKey: queryKeys.ynabImports });
    },
    onError: (err) => {
      toast(errorMessage(err, "Failed to dismiss"), "error");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: EditImportFormData }) => {
      const body: Record<string, unknown> = {
        ...data,
        gallons: data.gallons ? parseFloat(data.gallons) : null,
        pricePerGallon: data.pricePerGallon ? parseFloat(data.pricePerGallon) : null,
      };
      return apiFetch(`/api/ynab/imports/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ynabImports });
      toast("Import updated", "success");
      setEditingId(null);
    },
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch("/api/ynab/imports/pull", { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ynabImports });
      toast("Sync started", "success");
    },
    onError: (err) => {
      toast(errorMessage(err, "Sync failed"), "error");
    },
  });

  const { data, isPlaceholderData } = importsQuery;
  const totalPages = data ? Math.ceil(data.totalCount / pageSize) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">YNAB Imports</h1>
        <Button
          onClick={() => syncMutation.mutate()}
          pending={syncMutation.isPending}
          pendingLabel="Syncing..."
        >
          Sync Now
        </Button>
      </div>

      {/* Status filter */}
      <div className="flex gap-2">
        {["pending", "approved", "dismissed", "all"].map((status) => (
          <button
            key={status}
            onClick={() => {
              setStatusFilter(status);
              setPage(1);
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${
              statusFilter === status
                ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {data === undefined ? (
        <QueryState query={importsQuery} className="mt-10" />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No imports found"
          message={
            statusFilter === "pending"
              ? "No pending imports to review."
              : "No imports match this filter."
          }
        />
      ) : (
        <>
          {/* The rows of the previous page stay, dimmed, while the next loads. */}
          <div
            aria-busy={isPlaceholderData}
            className={`space-y-4 transition-opacity ${isPlaceholderData ? "opacity-50" : ""}`}
          >
            {data.items.map((imp) =>
              editingId === imp.id ? (
                <ImportEditForm
                  key={imp.id}
                  import_={imp}
                  vehicles={vehicles ?? []}
                  onSubmit={(formData) => {
                    if (!updateMutation.isPending)
                      updateMutation.mutate({ id: imp.id, data: formData });
                  }}
                  onCancel={() => setEditingId(null)}
                  isPending={updateMutation.isPending}
                  error={
                    updateMutation.error
                      ? errorMessage(updateMutation.error, "Failed to update")
                      : null
                  }
                />
              ) : (
                <ImportCard
                  key={imp.id}
                  import_={imp}
                  onEdit={() => {
                    // Drop the error of an earlier edit.
                    updateMutation.reset();
                    setEditingId(imp.id);
                  }}
                  onApprove={() => approveMutation.mutate(imp.id)}
                  onDismiss={() => dismissMutation.mutate(imp.id)}
                  pendingAction={
                    approving.includes(imp.id)
                      ? "approve"
                      : dismissing.includes(imp.id)
                        ? "dismiss"
                        : null
                  }
                />
              )
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {data.totalCount} import{data.totalCount !== 1 ? "s" : ""}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 disabled:opacity-50"
                >
                  Previous
                </button>
                <span
                  aria-live="polite"
                  className="flex items-center px-3 text-sm text-gray-500 dark:text-gray-400"
                >
                  <span className="sr-only">
                    Page {page} of {totalPages}
                  </span>
                  <span aria-hidden="true">
                    {page} / {totalPages}
                  </span>
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ImportCard({
  import_,
  onEdit,
  onApprove,
  onDismiss,
  pendingAction,
}: {
  import_: YnabImport;
  onEdit: () => void;
  onApprove: () => void;
  onDismiss: () => void;
  /** The action running on this import, if any. */
  pendingAction: "approve" | "dismiss" | null;
}) {
  const amount = Math.abs(import_.amountMilliunits / 1000);

  const statusColors: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    approved: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    dismissed: "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400",
  };

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">{import_.payeeName}</h3>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                statusColors[import_.status] ?? "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
              }`}
            >
              {import_.status}
            </span>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {formatDateOnly(import_.date)} &middot; ${amount.toFixed(2)}
          </p>
          {import_.memo && (
            <p className="text-sm text-gray-500 dark:text-gray-400">Memo: {import_.memo}</p>
          )}

          {/* Parsed details */}
          <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400">
            {import_.gallons != null && (
              <span>Gallons: {import_.gallons.toFixed(3)}</span>
            )}
            {import_.pricePerGallon != null && (
              <span>$/Gal: ${import_.pricePerGallon.toFixed(3)}</span>
            )}
            {import_.octaneRating != null && (
              <span>Octane: {import_.octaneRating}</span>
            )}
            {import_.odometerMiles != null && (
              <span>Odometer: {import_.odometerMiles.toLocaleString()}</span>
            )}
            {import_.vehicleName && (
              <span>Vehicle: {import_.vehicleName}</span>
            )}
          </div>
        </div>

        {import_.status === "pending" && (
          <div className="flex gap-2">
            <button
              onClick={onEdit}
              className="rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              Edit
            </button>
            <Button
              variant="success"
              size="sm"
              onClick={onApprove}
              pending={pendingAction === "approve"}
              pendingLabel="Approving..."
              disabled={pendingAction === "dismiss"}
            >
              Approve
            </Button>
            <Button
              variant="danger-outline"
              size="sm"
              onClick={onDismiss}
              pending={pendingAction === "dismiss"}
              pendingLabel="Dismissing..."
              disabled={pendingAction === "approve"}
            >
              Dismiss
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function ImportEditForm({
  import_,
  vehicles,
  onSubmit,
  onCancel,
  isPending,
  error,
}: {
  import_: YnabImport;
  vehicles: Vehicle[];
  onSubmit: (data: EditImportFormData) => void;
  onCancel: () => void;
  isPending: boolean;
  /** Why the last save failed, if it did. */
  error: string | null;
}) {
  const formId = useId();
  const {
    register,
    handleSubmit,
    control,
  } = useForm<EditImportFormData>({
    resolver: standardSchemaResolver(editImportSchema),
    defaultValues: {
      gallons: import_.gallons?.toString() ?? "",
      pricePerGallon: import_.pricePerGallon?.toString() ?? "",
      octaneRating: import_.octaneRating,
      odometerMiles: import_.odometerMiles,
      vehicleId: import_.vehicleId,
    },
  });

  const amount = Math.abs(import_.amountMilliunits / 1000);

  const inputClass =
    "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-gray-900 dark:text-gray-100 shadow-sm dark:shadow-gray-900/30 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none";

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30"
    >
      <div className="mb-4">
        <h3 className="font-semibold text-gray-900 dark:text-gray-100">{import_.payeeName}</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {formatDateOnly(import_.date)} &middot; ${amount.toFixed(2)}
        </p>
        {import_.memo && (
          <p className="text-sm text-gray-500 dark:text-gray-400">Memo: {import_.memo}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor={`${formId}-gallons`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Gallons</label>
          <Controller
            name="gallons"
            control={control}
            render={({ field }) => (
              <CurrencyInput
                id={`${formId}-gallons`}
                value={field.value ?? ""}
                onChange={field.onChange}
                decimals={3}
                placeholder="0.000"
                className={inputClass}
              />
            )}
          />
        </div>

        <div>
          <label htmlFor={`${formId}-pricePerGallon`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Price/Gallon</label>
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
        </div>

        <div>
          <label htmlFor={`${formId}-octaneRating`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Octane</label>
          <input
            id={`${formId}-octaneRating`}
            type="number"
            inputMode="numeric"
            {...register("octaneRating", { valueAsNumber: true })}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${formId}-odometerMiles`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Odometer</label>
          <Controller
            name="odometerMiles"
            control={control}
            render={({ field }) => (
              <CurrencyInput
                id={`${formId}-odometerMiles`}
                value={Number.isFinite(field.value) ? String(field.value) : ""}
                onChange={(v) => field.onChange(v === "" ? null : Number(v))}
                decimals={0}
                placeholder="0"
                className={inputClass}
              />
            )}
          />
        </div>

        <div>
          <label htmlFor={`${formId}-vehicleId`} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">Vehicle</label>
          <select id={`${formId}-vehicleId`} {...register("vehicleId")} className={inputClass}>
            <option value="">Select...</option>
            {vehicles
              .filter((v) => v.isActive)
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
          </select>
        </div>
      </div>

      <div>
        <FormError message={error} />
        <div className="mt-4 flex gap-2">
          <Button type="submit" pending={isPending} pendingLabel="Saving...">
            Save
          </Button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
        </div>
        <SlowPendingNotice pending={isPending} className="text-left" />
      </div>
    </form>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { apiFetch, apiFetchRaw } from "@/lib/api";
import { formatDateOnly } from "@/lib/date";
import type { FillUp, YnabSyncResult } from "@/lib/types";
import Spinner from "@/components/Spinner";
import { useToast } from "@/components/Toast";
import SyncBadge from "@/components/SyncBadge";

export default function FillUpDetail() {
  const { fillUpId } = useParams({ strict: false }) as { fillUpId: string };
  const { toast } = useToast();

  const { data: fillUp, isLoading } = useQuery({
    queryKey: ["fill-up", fillUpId],
    queryFn: () => apiFetch<FillUp>(`/api/fill-ups/${fillUpId}`),
  });

  const queryClient = useQueryClient();
  const ynabRetry = useMutation({
    mutationFn: () =>
      apiFetch<YnabSyncResult>(`/api/fill-ups/${fillUpId}/ynab-sync`, { method: "POST" }),
    onSuccess: (result) => {
      const { ynabSyncStatus: status, ynabSyncError: error } = result;
      if (status === "synced") toast("Sent to YNAB", "success");
      else if (status === "none") toast("YNAB sync is not configured", "info");
      else toast(error ?? `YNAB sync is ${status}`, "error", 8000);
    },
    onError: (err) => toast(err instanceof Error ? err.message : "YNAB sync failed", "error"),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["fill-up", fillUpId] }),
        queryClient.invalidateQueries({ queryKey: ["fill-ups"] }),
      ]),
  });

  async function handleViewReceipt() {
    // Open synchronously to preserve the user gesture; assign location after fetch.
    const tab = window.open("about:blank", "_blank");
    try {
      const res = await apiFetchRaw(`/api/fill-ups/${fillUpId}/receipt`);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = objectUrl;
        // Revoke after a delay so the tab has time to load the resource.
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } else {
        window.location.href = objectUrl;
      }
    } catch (err) {
      tab?.close();
      toast(err instanceof Error ? err.message : "Failed to load receipt", "error");
    }
  }

  if (isLoading) return <Spinner className="mt-20" />;
  if (!fillUp) return <p className="mt-10 text-center text-gray-500 dark:text-gray-400">Fill-up not found.</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Fill-Up Details</h1>
        <div className="flex gap-2">
          <Link
            to="/fill-ups/$fillUpId/edit"
            params={{ fillUpId }}
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Edit
          </Link>
          <Link
            to="/fill-ups"
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Back
          </Link>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Date" value={formatDateOnly(fillUp.date)} />
          <Field label="Vehicle" value={fillUp.vehicleLabel} />
          <Field label="Station" value={fillUp.stationName} />
          <Field label="Address" value={fillUp.stationAddress ?? "--"} />
          <Field label="Odometer" value={`${fillUp.odometerMiles.toLocaleString()} mi`} />
          <Field label="Gallons" value={fillUp.gallons.toFixed(3)} />
          <Field label="Price/Gallon" value={`$${fillUp.pricePerGallon.toFixed(3)}`} />
          <Field label="Total Cost" value={`$${fillUp.totalCost.toFixed(2)}`} />

          {fillUp.octaneRating && (
            <Field label="Octane" value={fillUp.octaneRating.toString()} />
          )}
          {fillUp.tripMiles != null && (
            <Field label="Trip Miles" value={fillUp.tripMiles.toFixed(1)} />
          )}
          {fillUp.mpg != null && (
            <Field label="MPG" value={fillUp.mpg.toFixed(1)} />
          )}
          {fillUp.costPerMile != null && (
            <Field label="Cost/Mile" value={`$${fillUp.costPerMile.toFixed(3)}`} />
          )}

          {fillUp.latitude != null && fillUp.longitude != null && (
            <Field
              label="Location"
              value={`${fillUp.latitude.toFixed(5)}, ${fillUp.longitude.toFixed(5)}`}
            />
          )}

          {fillUp.notes && <Field label="Notes" value={fillUp.notes} span2 />}
        </dl>
      </div>

      {/* Sync status */}
      <div className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30">
        <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-gray-100">Sync Status</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600 dark:text-gray-400">Paperless</span>
            <SyncBadge status={fillUp.paperlessSyncStatus} />
          </div>
          {fillUp.paperlessSyncedAt && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">Last Synced</span>
              <span className="text-sm text-gray-900 dark:text-gray-100">
                {new Date(fillUp.paperlessSyncedAt).toLocaleString()}
              </span>
            </div>
          )}
          {fillUp.paperlessSyncError && (
            <div className="rounded-lg bg-red-50 dark:bg-red-900/30 p-3 text-sm text-red-700 dark:text-red-400">
              {fillUp.paperlessSyncError}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600 dark:text-gray-400">YNAB</span>
            <SyncBadge status={fillUp.ynabSyncStatus} />
          </div>
          {fillUp.ynabSyncError && (
            <div className="rounded-lg bg-red-50 dark:bg-red-900/30 p-3 text-sm text-red-700 dark:text-red-400">
              {fillUp.ynabSyncError}
            </div>
          )}
          {(fillUp.ynabSyncStatus === "failed" || fillUp.ynabSyncStatus === "pending") && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => ynabRetry.mutate()}
                disabled={ynabRetry.isPending}
                className="rounded-lg border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
              >
                {ynabRetry.isPending
                  ? "Contacting YNAB…"
                  : fillUp.ynabSyncStatus === "failed"
                    ? "Retry YNAB Sync"
                    : "Check YNAB Again"}
              </button>
            </div>
          )}
          {fillUp.ynabAccountName && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">YNAB Account</span>
              <span className="text-sm text-gray-900 dark:text-gray-100">{fillUp.ynabAccountName}</span>
            </div>
          )}
          {fillUp.ynabCategoryName && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">YNAB Category</span>
              <span className="text-sm text-gray-900 dark:text-gray-100">{fillUp.ynabCategoryName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Receipt */}
      {fillUp.receiptUrl && (
        <div className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm dark:shadow-gray-900/30">
          <h2 className="mb-4 text-lg font-semibold text-gray-900 dark:text-gray-100">Receipt</h2>
          <button
            type="button"
            onClick={handleViewReceipt}
            className="inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            View Receipt
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
              />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  span2 = false,
}: {
  label: string;
  value: string;
  span2?: boolean;
}) {
  return (
    <div className={span2 ? "sm:col-span-2" : ""}>
      <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100">{value}</dd>
    </div>
  );
}

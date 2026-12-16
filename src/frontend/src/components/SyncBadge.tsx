const COLORS: Record<string, string> = {
  synced: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
  error: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

const NEUTRAL = "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400";

/** A pill showing a Paperless or YNAB sync status. */
export default function SyncBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${COLORS[status] ?? NEUTRAL}`}
    >
      {status}
    </span>
  );
}

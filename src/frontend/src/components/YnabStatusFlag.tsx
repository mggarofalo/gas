import SyncBadge from "@/components/SyncBadge";

/** Flags a fill-up whose YNAB send failed or is pending; shows nothing otherwise. */
export default function YnabStatusFlag({ status, error }: { status: string; error: string | null }) {
  if (status !== "failed" && status !== "pending") return null;
  return <SyncBadge status={status} label={`YNAB ${status}`} title={error ?? undefined} />;
}

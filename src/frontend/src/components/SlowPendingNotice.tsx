import { useEffect, useRef } from "react";
import { useSlowPending } from "@/lib/useSlowPending";

interface SlowPendingNoticeProps {
  pending: boolean;
  /** The first message, shown after 3 seconds. */
  label?: string;
  className?: string;
}

/**
 * A line under a save button that explains a long wait. Always mounted, so a
 * screen reader announces the text when it appears.
 */
export default function SlowPendingNotice({
  pending,
  label = "Still saving…",
  className = "",
}: SlowPendingNoticeProps) {
  const stage = useSlowPending(pending);
  const ref = useRef<HTMLParagraphElement>(null);

  // The line appears under a button that is often at the bottom edge of a
  // phone's screen; bring it into view when it does.
  useEffect(() => {
    if (stage) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [stage]);

  return (
    <p
      ref={ref}
      role="status"
      aria-live="polite"
      className={`text-sm text-gray-500 dark:text-gray-400 ${stage ? "mt-2" : ""} ${className}`}
    >
      {stage === "slow" && label}
      {stage === "stalled" && "Taking longer than usual. Keep this page open."}
    </p>
  );
}

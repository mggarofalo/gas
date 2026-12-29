import { useEffect, useState } from "react";

export const SLOW_AFTER_MS = 3_000;
export const STALLED_AFTER_MS = 15_000;

export type SlowPending = null | "slow" | "stalled";

/**
 * How long a pending action has been running: null at first, "slow" after
 * 3 seconds, "stalled" after 15. Back to null as soon as it ends.
 */
export function useSlowPending(pending: boolean): SlowPending {
  const [stage, setStage] = useState<SlowPending>(null);

  useEffect(() => {
    if (!pending) return;
    const slow = setTimeout(() => setStage("slow"), SLOW_AFTER_MS);
    const stalled = setTimeout(() => setStage("stalled"), STALLED_AFTER_MS);
    return () => {
      clearTimeout(slow);
      clearTimeout(stalled);
      setStage(null);
    };
  }, [pending]);

  return pending ? stage : null;
}

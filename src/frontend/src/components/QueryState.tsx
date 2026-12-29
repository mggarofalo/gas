import { useEffect, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/lib/api";
import Spinner from "@/components/Spinner";

/** How long a first load may take before the spinner shows. */
export const SPINNER_DELAY_MS = 200;

interface QueryStateProps {
  /** A query that has no data yet. */
  query: Pick<UseQueryResult, "error" | "fetchStatus" | "refetch">;
  /** Shown for a 404 instead of the error and "Try again". */
  notFoundMessage?: string;
  className?: string;
}

/**
 * What a page shows in place of data it doesn't have: an error panel when the
 * load failed, an offline notice when it is waiting for a connection, and
 * otherwise a spinner. A page with data never renders this, so a failed
 * background refresh leaves the data on screen.
 */
export default function QueryState({
  query,
  notFoundMessage,
  className = "mt-20",
}: QueryStateProps) {
  const { error, fetchStatus, refetch } = query;

  if (error) {
    const notFound =
      notFoundMessage && error instanceof ApiError && error.status === 404;
    return (
      <div
        role="alert"
        className={`mx-auto max-w-md rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-900/20 p-6 text-center ${className}`}
      >
        <p className="text-sm font-semibold text-red-800 dark:text-red-300">
          {notFound ? notFoundMessage : "Couldn't load this page"}
        </p>
        {!notFound && (
          <>
            <p className="mt-1 text-sm text-red-700 dark:text-red-400">
              {errorMessage(error, "Something went wrong.")}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 rounded-lg border border-red-300 dark:border-red-700 px-3 py-1.5 text-sm font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/40"
            >
              Try again
            </button>
          </>
        )}
      </div>
    );
  }

  if (fetchStatus === "paused") {
    return (
      <div
        role="status"
        className={`mx-auto max-w-md rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-6 text-center ${className}`}
      >
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          You're offline
        </p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          This page will load when your connection is back.
        </p>
      </div>
    );
  }

  return <DelayedSpinner className={className} />;
}

/** A spinner that stays hidden for a moment, so a fast load doesn't flash one. */
function DelayedSpinner({ className }: { className: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), SPINNER_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return visible ? <Spinner className={className} /> : null;
}

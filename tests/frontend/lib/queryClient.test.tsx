import { describe, it, expect, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClientProvider, useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError, errorMessage, RequestTimeoutError } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

afterEach(() => {
  onlineManager.setOnline(true);
  queryClient.clear();
});

describe("queryClient", () => {
  it("sends a mutation while offline, so it fails instead of pausing", async () => {
    onlineManager.setOnline(false);
    const { result } = renderHook(
      () =>
        useMutation({
          // What fetch() does with no connection.
          mutationFn: () => Promise.reject(new TypeError("Failed to fetch")),
        }),
      { wrapper }
    );

    result.current.mutate();

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.isPaused).toBe(false);
    expect(errorMessage(result.current.error, "Failed to save")).toBe(
      "Couldn't reach the server"
    );
  });

  describe("query retries", () => {
    const retry = queryClient.getDefaultOptions().queries!.retry as (
      failureCount: number,
      error: Error
    ) => boolean;

    it.each([400, 401, 403, 404, 409, 422])("does not retry a %i", (status) => {
      expect(retry(0, new ApiError("x", status))).toBe(false);
    });

    it.each([408, 429, 500, 503])("retries a %i once", (status) => {
      expect(retry(0, new ApiError("x", status))).toBe(true);
      expect(retry(1, new ApiError("x", status))).toBe(false);
    });

    it("retries a network failure once", () => {
      expect(retry(0, new TypeError("Failed to fetch"))).toBe(true);
      expect(retry(1, new TypeError("Failed to fetch"))).toBe(false);
    });

    it("does not retry a read that timed out", () => {
      expect(retry(0, new RequestTimeoutError())).toBe(false);
    });
  });
});

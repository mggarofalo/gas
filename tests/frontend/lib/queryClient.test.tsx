import { describe, it, expect, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { onlineManager, QueryClientProvider, useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorMessage } from "@/lib/api";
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
});

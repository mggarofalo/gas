import { QueryClient } from "@tanstack/react-query";
import { isTransient, RequestTimeoutError } from "@/lib/api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // One more try for a failure that may pass (network, 408, 429, 5xx).
      // Not for other responses, which won't change, nor for a timeout,
      // which has already used up the wait.
      retry: (failureCount, error) =>
        failureCount < 1 &&
        isTransient(error) &&
        !(error instanceof RequestTimeoutError),
    },
    mutations: {
      // Send a save even when the browser says it is offline. The default
      // pauses it until the connection returns, which leaves "Saving..." up
      // with no end; this way fetch() fails and the form says so.
      networkMode: "always",
    },
  },
});

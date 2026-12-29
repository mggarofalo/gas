import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
    mutations: {
      // Send a save even when the browser says it is offline. The default
      // pauses it until the connection returns, which leaves "Saving..." up
      // with no end; this way fetch() fails and the form says so.
      networkMode: "always",
    },
  },
});

import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import QueryState, { SPINNER_DELAY_MS } from "@/components/QueryState";

function Page({ queryFn, notFoundMessage }: { queryFn: () => Promise<string>; notFoundMessage?: string }) {
  const query = useQuery({ queryKey: ["thing"], queryFn });
  if (query.data === undefined) {
    return <QueryState query={query} notFoundMessage={notFoundMessage} />;
  }
  return <p>data: {query.data}</p>;
}

function renderPage(queryFn: () => Promise<string>, notFoundMessage?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Page queryFn={queryFn} notFoundMessage={notFoundMessage} />
    </QueryClientProvider>,
  );
  return client;
}

afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

describe("QueryState", () => {
  it("shows a labelled spinner only after 200 ms", () => {
    vi.useFakeTimers();
    renderPage(() => new Promise(() => {}));

    act(() => {
      vi.advanceTimersByTime(SPINNER_DELAY_MS - 1);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });

  it("shows no spinner when the data arrives quickly", async () => {
    renderPage(() => Promise.resolve("ready"));

    expect(await screen.findByText("data: ready")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the error and loads again on Try again", async () => {
    const queryFn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiError("Database is unavailable", 500))
      .mockResolvedValueOnce("ready");
    renderPage(queryFn);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load this page");
    expect(alert).toHaveTextContent("Database is unavailable");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("data: ready")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it("says the server could not be reached for a network failure", async () => {
    renderPage(() => Promise.reject(new TypeError("Failed to fetch")));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't reach the server");
  });

  it("shows the not-found text for a 404, without Try again", async () => {
    renderPage(() => Promise.reject(new ApiError("", 404)), "Fill-up not found.");

    expect(await screen.findByRole("alert")).toHaveTextContent("Fill-up not found.");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("treats a 404 like any error when the page has no not-found text", async () => {
    renderPage(() => Promise.reject(new ApiError("No such thing", 404)));

    expect(await screen.findByRole("alert")).toHaveTextContent("No such thing");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("says the browser is offline, then loads when the connection returns", async () => {
    onlineManager.setOnline(false);
    const queryFn = vi.fn(() => Promise.resolve("ready"));
    renderPage(queryFn);

    expect(await screen.findByText("You're offline")).toBeInTheDocument();
    expect(queryFn).not.toHaveBeenCalled();

    act(() => onlineManager.setOnline(true));

    expect(await screen.findByText("data: ready")).toBeInTheDocument();
  });

  it("keeps the data on screen when a refresh fails", async () => {
    const queryFn = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("ready")
      .mockRejectedValueOnce(new ApiError("Database is unavailable", 500));
    const client = renderPage(queryFn);
    await screen.findByText("data: ready");

    await act(() => client.refetchQueries({ queryKey: ["thing"] }));

    await waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    expect(screen.getByText("data: ready")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

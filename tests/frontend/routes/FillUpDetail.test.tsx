import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { findPageAlert } from "../pageAlert";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/Toast";
import type { FillUp } from "@/lib/types";

const mockApiFetch = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ fillUpId: "fill-up-1" }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
  apiFetchRaw: vi.fn(),
}));

const { default: FillUpDetail } = await import("@/routes/FillUpDetail");

const TOKEN_ERROR = "YNAB API token is invalid or revoked";

function makeFillUp(overrides: Partial<FillUp> = {}): FillUp {
  return {
    id: "fill-up-1", vehicleId: "v1", vehicleLabel: "2025 Honda Civic", date: "2026-12-01",
    odometerMiles: 1000, gallons: 10, pricePerGallon: 3, totalCost: 30, octaneRating: 87,
    stationName: "Costco", stationAddress: null, latitude: null, longitude: null, receiptUrl: null,
    tripMiles: null, mpg: null, costPerMile: null,
    paperlessSyncStatus: "none", paperlessSyncedAt: null, paperlessSyncError: null,
    ynabSyncStatus: "synced", ynabSyncError: null,
    ynabAccountId: null, ynabAccountName: null, ynabCategoryId: null, ynabCategoryName: null,
    notes: null, createdAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

/** Serves the fill-up from `state` and answers the sync call with `syncResult`, updating `state`. */
function serve(state: { fillUp: FillUp }, syncResult?: () => Promise<unknown>) {
  mockApiFetch.mockImplementation((url: string, options?: RequestInit) => {
    if (url === "/api/fill-ups/fill-up-1/ynab-sync" && options?.method === "POST") {
      return syncResult!();
    }
    if (url === "/api/fill-ups/fill-up-1") return Promise.resolve(state.fillUp);
    return Promise.reject(new Error(`unexpected ${url}`));
  });
}

function renderDetail() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <FillUpDetail />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

function syncCalls() {
  return mockApiFetch.mock.calls.filter((c) => c[0] === "/api/fill-ups/fill-up-1/ynab-sync");
}

describe("FillUpDetail YNAB retry", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  it("shows the YNAB error and a retry for a failed send", async () => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: "failed", ynabSyncError: TOKEN_ERROR }) });
    renderDetail();

    expect(await screen.findByText(TOKEN_ERROR)).toBeInTheDocument();
    expect(screen.getByText("failed")).toHaveClass("bg-red-100");
    expect(screen.getByRole("button", { name: "Retry YNAB Sync" })).toBeEnabled();
  });

  it("offers a check, not a resend, for a pending send", async () => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: "pending" }) });
    renderDetail();

    expect(await screen.findByRole("button", { name: "Check YNAB Again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry YNAB Sync" })).not.toBeInTheDocument();
  });

  it.each(["synced", "none"])("offers no retry when the status is %s", async (status) => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: status }) });
    renderDetail();

    await screen.findByText("Fill-Up Details");
    expect(screen.queryByRole("button", { name: /YNAB/ })).not.toBeInTheDocument();
  });

  it("retries once, reloads the fill-up and reports success", async () => {
    const state = { fillUp: makeFillUp({ ynabSyncStatus: "failed", ynabSyncError: TOKEN_ERROR }) };
    let resolveSync!: (v: unknown) => void;
    serve(state, () => new Promise((r) => { resolveSync = r; }));
    renderDetail();

    const button = await screen.findByRole("button", { name: "Retry YNAB Sync" });
    await userEvent.click(button);
    const busy = screen.getByRole("button", { name: "Contacting YNAB…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).not.toBeDisabled();
    await userEvent.click(busy);
    expect(syncCalls()).toHaveLength(1);

    state.fillUp = makeFillUp({ ynabSyncStatus: "synced" });
    resolveSync({ ynabSyncStatus: "synced", ynabTransactionId: "tx-1", ynabSyncError: null });

    expect(await screen.findByText("Sent to YNAB")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("synced")).toHaveClass("bg-green-100"));
    expect(screen.queryByText(TOKEN_ERROR)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /YNAB/ })).not.toBeInTheDocument();
  });

  it("shows the returned error when the retry fails again", async () => {
    const state = { fillUp: makeFillUp({ ynabSyncStatus: "failed", ynabSyncError: "old error" }) };
    serve(state, () => {
      state.fillUp = makeFillUp({ ynabSyncStatus: "failed", ynabSyncError: TOKEN_ERROR });
      return Promise.resolve({ ynabSyncStatus: "failed", ynabTransactionId: null, ynabSyncError: TOKEN_ERROR });
    });
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Retry YNAB Sync" }));

    // Once in the toast, once in the reloaded sync status.
    await waitFor(() => expect(screen.getAllByText(TOKEN_ERROR)).toHaveLength(2));
    expect(screen.getByRole("button", { name: "Retry YNAB Sync" })).toBeEnabled();
  });

  it("says when YNAB sync is not configured", async () => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: "failed" }) }, () =>
      Promise.resolve({ ynabSyncStatus: "none", ynabTransactionId: null, ynabSyncError: null }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Retry YNAB Sync" }));
    expect(await screen.findByText("YNAB sync is not configured")).toBeInTheDocument();
  });

  it("names the status when a retry returns no error text", async () => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: "pending" }) }, () =>
      Promise.resolve({ ynabSyncStatus: "pending", ynabTransactionId: null, ynabSyncError: null }),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Check YNAB Again" }));
    expect(await screen.findByText("YNAB sync is pending")).toBeInTheDocument();
  });

  it("shows the message when the call itself fails", async () => {
    serve({ fillUp: makeFillUp({ ynabSyncStatus: "failed" }) }, () =>
      Promise.reject(new Error("Network down")),
    );
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Retry YNAB Sync" }));
    expect(await screen.findByText("Network down")).toBeInTheDocument();
  });
});

describe("FillUpDetail load states", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  it("shows the error panel, not 'not found', when the fill-up fails to load", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockRejectedValue(new ApiError("Database is unavailable", 500));
    renderDetail();

    const alert = await findPageAlert();
    expect(alert).toHaveTextContent("Database is unavailable");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("Fill-up not found.")).not.toBeInTheDocument();
  });

  it("loads the fill-up when Try again succeeds", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockRejectedValueOnce(new ApiError("Database is unavailable", 500));
    mockApiFetch.mockResolvedValue(makeFillUp());
    renderDetail();

    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Fill-Up Details")).toBeInTheDocument();
  });

  it("says the fill-up was not found for a 404, without Try again", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockRejectedValue(new ApiError("", 404));
    renderDetail();

    expect(await findPageAlert()).toHaveTextContent("Fill-up not found.");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});

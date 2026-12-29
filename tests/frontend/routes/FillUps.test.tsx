import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mockApiFetch = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string; [k: string]: unknown }) => (
    <a href={to} {...props}>{children}</a>
  ),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

const { default: FillUps } = await import("@/routes/FillUps");

function renderFillUps() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <FillUps />
    </QueryClientProvider>,
  );
}

function lastListParams(): URLSearchParams {
  const urls = mockApiFetch.mock.calls
    .map((call) => call[0] as string)
    .filter((url) => url.startsWith("/api/fill-ups?"));
  return new URLSearchParams(urls[urls.length - 1].split("?")[1]);
}

describe("FillUps date filter", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockApiFetch.mockImplementation((url: string) =>
      Promise.resolve(
        url === "/api/vehicles" ? [] : { items: [], page: 1, pageSize: 15, totalCount: 0 },
      ),
    );
  });

  it("sends the from and to dates as startDate and endDate", async () => {
    renderFillUps();

    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2026-01-31" } });

    await waitFor(() => {
      const params = lastListParams();
      expect(params.get("startDate")).toBe("2026-01-01");
      expect(params.get("endDate")).toBe("2026-01-31");
    });
    const params = lastListParams();
    expect(params.has("dateFrom")).toBe(false);
    expect(params.has("dateTo")).toBe(false);
  });

  it("sends no date parameters when no dates are set", async () => {
    renderFillUps();

    await waitFor(() => expect(mockApiFetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/fill-ups\?/)));
    const params = lastListParams();
    expect(params.has("startDate")).toBe(false);
    expect(params.has("endDate")).toBe(false);
  });
});

describe("FillUps YNAB status flag", () => {
  const base = {
    vehicleId: "v1", vehicleLabel: "2025 Honda Civic", odometerMiles: 1000, gallons: 10,
    pricePerGallon: 3, totalCost: 30, mpg: null, ynabSyncError: null,
  };

  beforeEach(() => {
    mockApiFetch.mockReset();
    mockApiFetch.mockImplementation((url: string) =>
      Promise.resolve(
        url === "/api/vehicles"
          ? []
          : {
              items: [
                { ...base, id: "a", date: "2026-12-02", stationName: "Failed Station",
                  ynabSyncStatus: "failed", ynabSyncError: "YNAB API token is invalid or revoked" },
                { ...base, id: "b", date: "2026-12-01", stationName: "Synced Station", ynabSyncStatus: "synced" },
              ],
              page: 1, pageSize: 15, totalCount: 2,
            },
      ),
    );
  });

  it("flags only the failed fill-up, in the table and the card, with the error as tooltip", async () => {
    renderFillUps();

    const flags = await screen.findAllByText("YNAB failed");
    expect(flags).toHaveLength(2); // table row and mobile card
    for (const flag of flags) {
      expect(flag).toHaveAttribute("title", "YNAB API token is invalid or revoked");
    }
    expect(screen.queryByText(/YNAB synced/)).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "YNAB" })).toBeInTheDocument();
  });
});

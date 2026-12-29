import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

const { ApiError } = await import("@/lib/api");

const row = {
  id: "f1", vehicleId: "v1", vehicleLabel: "2025 Honda Civic", date: "2026-12-01",
  odometerMiles: 1000, gallons: 10, pricePerGallon: 3, totalCost: 30, octaneRating: 87,
  stationName: "Costco", tripMiles: null, mpg: null, ynabSyncStatus: "none", ynabSyncError: null,
};

describe("FillUps load states", () => {
  let list: () => Promise<unknown>;

  beforeEach(() => {
    mockApiFetch.mockReset();
    mockApiFetch.mockImplementation((url: string) =>
      url === "/api/vehicles" ? Promise.resolve([]) : list(),
    );
  });

  it("shows the error panel, not the empty state, when the list fails to load", async () => {
    list = () => Promise.reject(new ApiError("Database is unavailable", 500));
    renderFillUps();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Database is unavailable");
    expect(screen.queryByText("No fill-ups found")).not.toBeInTheDocument();
  });

  it("loads the list when Try again succeeds", async () => {
    list = () => Promise.reject(new ApiError("Database is unavailable", 500));
    renderFillUps();
    await screen.findByRole("alert");

    list = () => Promise.resolve({ items: [row], page: 1, pageSize: 15, totalCount: 1 });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect((await screen.findAllByText("Costco")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("still shows the empty state when the list loads with nothing in it", async () => {
    list = () => Promise.resolve({ items: [], page: 1, pageSize: 15, totalCount: 0 });
    renderFillUps();

    expect(await screen.findByText("No fill-ups found")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("FillUps paging and filtering", () => {
  const civic = { id: "v1", label: "2025 Honda Civic" };
  /** One row per page, named for the request that produced it. */
  function pageOf(station: string) {
    return { items: [{ ...row, stationName: station }], page: 1, pageSize: 15, totalCount: 40 };
  }
  let next: { resolve: (value: unknown) => void } | null;

  beforeEach(() => {
    mockApiFetch.mockReset();
    next = null;
    mockApiFetch.mockImplementation((url: string) => {
      if (url === "/api/vehicles") return Promise.resolve([civic]);
      const params = new URLSearchParams(url.split("?")[1]);
      // The first page, unfiltered, answers at once; anything else waits for the test.
      if (params.get("page") === "1" && !params.get("vehicleId")) {
        return Promise.resolve(pageOf("Costco"));
      }
      return new Promise((resolve) => {
        next = { resolve };
      });
    });
  });

  function rowsRegion() {
    return screen.getAllByText("Costco")[0].closest("[aria-busy]") as HTMLElement;
  }

  it("keeps the previous page, dimmed and busy, until the next arrives", async () => {
    renderFillUps();
    await screen.findAllByText("Costco");
    expect(rowsRegion()).toHaveAttribute("aria-busy", "false");

    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(rowsRegion()).toHaveAttribute("aria-busy", "true"));
    expect(rowsRegion()).toHaveClass("opacity-50");
    expect(screen.getAllByText("Costco").length).toBeGreaterThan(0);
    expect(screen.queryByRole("status")).not.toBeInTheDocument(); // no spinner
    expect(screen.getByText("Page 2 of 3")).toHaveAttribute("class", "sr-only");
    expect(screen.getByText("Page 2 of 3").parentElement).toHaveAttribute("aria-live", "polite");

    next!.resolve(pageOf("Shell"));

    expect((await screen.findAllByText("Shell")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Costco")).not.toBeInTheDocument();
    const region = screen.getAllByText("Shell")[0].closest("[aria-busy]");
    expect(region).toHaveAttribute("aria-busy", "false");
    expect(region).not.toHaveClass("opacity-50");
  });

  it("keeps the unfiltered rows, dimmed, while a filter loads", async () => {
    renderFillUps();
    await screen.findAllByText("Costco");

    await userEvent.selectOptions(
      screen.getByLabelText("Vehicle"),
      await screen.findByRole("option", { name: civic.label }),
    );

    await waitFor(() => expect(rowsRegion()).toHaveAttribute("aria-busy", "true"));
    expect(screen.queryByText("No fill-ups found")).not.toBeInTheDocument();

    next!.resolve(pageOf("Shell"));
    expect((await screen.findAllByText("Shell")).length).toBeGreaterThan(0);
  });

  it("shows the error panel when the next page fails", async () => {
    renderFillUps();
    await screen.findAllByText("Costco");
    mockApiFetch.mockImplementation((url: string) =>
      url === "/api/vehicles"
        ? Promise.resolve([civic])
        : Promise.reject(new ApiError("Database is unavailable", 500)),
    );

    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Database is unavailable");
    expect(screen.queryByText("Costco")).not.toBeInTheDocument();
  });
});

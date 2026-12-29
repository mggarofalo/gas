import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/Toast";

const mockApiFetch = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

/** A promise the test settles by hand, to hold a request open. */
function deferred<T = unknown>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const { default: YnabImports } = await import("@/routes/YnabImports");

function makeImport(id: string, payeeName: string) {
  return {
    id, ynabTransactionId: `tx-${id}`, date: "2026-12-01", payeeName, amountMilliunits: -30000,
    memo: null, gallons: 10, pricePerGallon: 3, octaneRating: 87, odometerMiles: 1000,
    vehicleName: "2025 Honda Civic", vehicleId: "v1", status: "pending",
  };
}

function renderImports() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <YnabImports />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

/** The card of the import from this payee. */
async function card(payee: string) {
  const name = await screen.findByText(payee);
  return within(name.closest("div.rounded-xl") as HTMLElement);
}

function posts() {
  return mockApiFetch.mock.calls.filter((c) => c[1]?.method === "POST").map((c) => c[0] as string);
}

describe("YnabImports row actions", () => {
  let imports: ReturnType<typeof makeImport>[];
  let actions: Record<string, ReturnType<typeof deferred>>;

  beforeEach(() => {
    mockApiFetch.mockReset();
    imports = [makeImport("i1", "Costco Gas"), makeImport("i2", "Shell")];
    actions = {};
    mockApiFetch.mockImplementation((url: string, options?: RequestInit) => {
      if (url === "/api/vehicles") return Promise.resolve([]);
      if (url.startsWith("/api/ynab/imports?")) {
        return Promise.resolve({ items: imports, page: 1, pageSize: 20, totalCount: imports.length });
      }
      if (options?.method === "POST" || options?.method === "DELETE") {
        return (actions[url] = deferred()).promise;
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("marks only the approved row as pending and leaves the other row usable", async () => {
    renderImports();
    const costco = await card("Costco Gas");
    const shell = await card("Shell");

    await userEvent.click(costco.getByRole("button", { name: "Approve" }));

    const busy = costco.getByRole("button", { name: "Approving..." });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(costco.getByRole("button", { name: "Dismiss" })).toBeDisabled();
    for (const name of ["Approve", "Dismiss"]) {
      const button = shell.getByRole("button", { name });
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute("aria-disabled");
    }

    await userEvent.click(busy);
    expect(posts()).toHaveLength(1);
  });

  it("keeps both rows pending when two are approved one after the other", async () => {
    renderImports();
    const costco = await card("Costco Gas");
    const shell = await card("Shell");

    await userEvent.click(costco.getByRole("button", { name: "Approve" }));
    await userEvent.click(shell.getByRole("button", { name: "Approve" }));

    expect(costco.getByRole("button", { name: "Approving..." })).toBeInTheDocument();
    expect(shell.getByRole("button", { name: "Approving..." })).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
  });

  it("marks a dismissed row as pending and disables its Approve", async () => {
    renderImports();
    const costco = await card("Costco Gas");

    await userEvent.click(costco.getByRole("button", { name: "Dismiss" }));

    expect(costco.getByRole("button", { name: "Dismissing..." })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(costco.getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("reports the result in a toast and drops the row once the list has reloaded", async () => {
    renderImports();
    const costco = await card("Costco Gas");
    await userEvent.click(costco.getByRole("button", { name: "Approve" }));

    imports = [imports[1]];
    actions[posts()[0]].resolve(undefined);

    expect(await screen.findByText("Import approved and fill-up created")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Costco Gas")).not.toBeInTheDocument());
    expect(screen.getByText("Shell")).toBeInTheDocument();
  });

  it("reports a failed approval in a toast and frees the row", async () => {
    renderImports();
    const costco = await card("Costco Gas");
    await userEvent.click(costco.getByRole("button", { name: "Approve" }));

    actions[posts()[0]].reject(new Error("Vehicle is required"));

    expect(await screen.findByText("Vehicle is required")).toBeInTheDocument();
    await waitFor(() =>
      expect(costco.getByRole("button", { name: "Approve" })).not.toHaveAttribute("aria-disabled"),
    );
    expect(costco.getByRole("button", { name: "Dismiss" })).toBeEnabled();
  });
});

describe("YnabImports paging and filtering", () => {
  it("keeps the previous tab's rows, dimmed and busy, until the next tab arrives", async () => {
    mockApiFetch.mockReset();
    let approved!: (value: unknown) => void;
    mockApiFetch.mockImplementation((url: string) => {
      if (url === "/api/vehicles") return Promise.resolve([]);
      if (url.includes("status=pending")) {
        return Promise.resolve({ items: [makeImport("i1", "Costco Gas")], page: 1, pageSize: 20, totalCount: 1 });
      }
      return new Promise((resolve) => {
        approved = resolve;
      });
    });
    renderImports();
    const region = () => screen.getByText("Costco Gas").closest("[aria-busy]") as HTMLElement;
    await screen.findByText("Costco Gas");
    expect(region()).toHaveAttribute("aria-busy", "false");

    await userEvent.click(screen.getByRole("button", { name: "approved" }));

    await waitFor(() => expect(region()).toHaveAttribute("aria-busy", "true"));
    expect(region()).toHaveClass("opacity-50");

    approved({
      items: [{ ...makeImport("i2", "Shell"), status: "approved" }],
      page: 1, pageSize: 20, totalCount: 1,
    });

    expect(await screen.findByText("Shell")).toBeInTheDocument();
    expect(screen.queryByText("Costco Gas")).not.toBeInTheDocument();
  });
});


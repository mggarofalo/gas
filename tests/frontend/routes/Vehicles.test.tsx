import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { findPageAlert, queryPageAlert } from "../pageAlert";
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

const { default: Vehicles } = await import("@/routes/Vehicles");

function makeVehicle(id: string, model: string, isActive: boolean) {
  return {
    id, year: 2025, make: "Honda", model, notes: null, octaneRating: 87, isActive,
    label: `2025 Honda ${model}`, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
  };
}

function renderVehicles() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <Vehicles />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

/** The card of the vehicle with this label. */
async function card(label: string) {
  const heading = await screen.findByRole("heading", { name: label });
  return within(heading.closest("div.rounded-xl") as HTMLElement);
}

describe("Vehicles row actions", () => {
  let vehicles: ReturnType<typeof makeVehicle>[];
  let action: ReturnType<typeof deferred>;

  beforeEach(() => {
    mockApiFetch.mockReset();
    vehicles = [makeVehicle("v1", "Civic", false), makeVehicle("v2", "Accord", false), makeVehicle("v3", "Pilot", true)];
    action = deferred();
    mockApiFetch.mockImplementation((url: string, options?: RequestInit) => {
      if (url === "/api/vehicles?active=false") return Promise.resolve(vehicles);
      if (options?.method === "POST" || options?.method === "DELETE") return action.promise;
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("shows Reactivate as pending on the pressed row only", async () => {
    renderVehicles();
    const civic = await card("2025 Honda Civic");
    const accord = await card("2025 Honda Accord");

    await userEvent.click(civic.getByRole("button", { name: "Reactivate" }));

    const busy = civic.getByRole("button", { name: "Reactivating..." });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).not.toBeDisabled();
    const other = accord.getByRole("button", { name: "Reactivate" });
    expect(other).not.toHaveAttribute("aria-disabled");
    expect(other).toBeEnabled();

    // A second press on the busy row sends nothing.
    await userEvent.click(busy);
    expect(mockApiFetch.mock.calls.filter((c) => c[1]?.method === "POST")).toHaveLength(1);
  });

  it("keeps the row pending until the list has reloaded, then reports the result", async () => {
    renderVehicles();
    const civic = await card("2025 Honda Civic");
    await userEvent.click(civic.getByRole("button", { name: "Reactivate" }));

    vehicles = [makeVehicle("v1", "Civic", true), vehicles[1], vehicles[2]];
    action.resolve(undefined);

    expect(await screen.findByText("Vehicle reactivated")).toBeInTheDocument();
    expect(await civic.findByRole("button", { name: "Deactivate" })).toBeInTheDocument();
    expect(civic.queryByRole("button", { name: "Reactivate" })).not.toBeInTheDocument();
  });

  it("shows Deactivate as pending after the confirm", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderVehicles();
    const pilot = await card("2025 Honda Pilot");

    await userEvent.click(pilot.getByRole("button", { name: "Deactivate" }));

    expect(pilot.getByRole("button", { name: "Deactivating..." })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("reports a failed action in a toast and frees the row", async () => {
    renderVehicles();
    const civic = await card("2025 Honda Civic");
    await userEvent.click(civic.getByRole("button", { name: "Reactivate" }));

    action.reject(new Error("Vehicle is locked"));

    expect(await screen.findByText("Vehicle is locked")).toBeInTheDocument();
    await waitFor(() =>
      expect(civic.getByRole("button", { name: "Reactivate" })).not.toHaveAttribute("aria-disabled"),
    );
  });
});

describe("Vehicles form errors", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    const vehicles = [makeVehicle("v1", "Civic", true), makeVehicle("v2", "Accord", true)];
    mockApiFetch.mockImplementation((url: string, options?: RequestInit) => {
      if (url === "/api/vehicles?active=false") return Promise.resolve(vehicles);
      if (options?.method === "PUT") return Promise.reject(new Error("Make is too long"));
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it("shows a failed edit inline, and not on the next vehicle's form", async () => {
    renderVehicles();
    const civic = await card("2025 Honda Civic");
    await userEvent.click(civic.getByRole("button", { name: "Edit" }));
    await userEvent.click(screen.getByRole("button", { name: "Update" }));

    const alert = await findPageAlert();
    expect(alert).toHaveTextContent("Make is too long");
    expect(alert.closest("form")).not.toBeNull();
    expect(screen.getAllByText("Make is too long")).toHaveLength(1); // no toast

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const accord = await card("2025 Honda Accord");
    await userEvent.click(accord.getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
    expect(queryPageAlert()).toBeNull();
  });
});


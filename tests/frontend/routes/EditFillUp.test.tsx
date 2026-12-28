import type { ReactNode } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/Toast";

const mockApiFetch = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ fillUpId: "fill-up-1" }),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

const { default: EditFillUp } = await import("@/routes/EditFillUp");

const civic = { id: "vehicle-1", year: 2025, make: "Honda", model: "Civic", notes: null, octaneRating: 87, isActive: true, label: "2025 Honda Civic" };
const sienna = { id: "vehicle-2", year: 2022, make: "Toyota", model: "Sienna", notes: null, octaneRating: 87, isActive: true, label: "2022 Toyota Sienna" };

const fillUp = {
  id: "fill-up-1", vehicleId: civic.id, date: "2026-10-10",
  odometerMiles: 1000, gallons: 12.5, pricePerGallon: 3.2, totalCost: 40,
  stationName: "Station", notes: null, latitude: null, longitude: null,
  octaneRating: 87, stationAddress: null, receiptUrl: null,
};

function renderEdit(vehicles = [civic, sienna], storedFillUp = fillUp) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(["vehicles", "all"], vehicles);
  client.setQueryData(["fill-up", "fill-up-1"], storedFillUp);
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <EditFillUp />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function submittedForm(): Promise<FormData> {
  await waitFor(() =>
    expect(mockApiFetch).toHaveBeenCalledWith("/api/fill-ups/fill-up-1", expect.objectContaining({ method: "PUT" })),
  );
  const call = mockApiFetch.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === "PUT")!;
  return (call[1] as RequestInit).body as FormData;
}

describe("EditFillUp", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockApiFetch.mockResolvedValue(fillUp);
  });

  it("sends the chosen vehicle", async () => {
    const user = userEvent.setup();
    renderEdit();

    await user.selectOptions(await screen.findByLabelText("Vehicle"), sienna.id);
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect((await submittedForm()).get("vehicleId")).toBe(sienna.id);
  });

  it("leaves total, price and gallons alone when neither total nor price changed", async () => {
    const user = userEvent.setup();
    renderEdit();

    const station = await screen.findByLabelText("Station Name");
    await user.clear(station);
    await user.type(station, "Other Station");
    await user.click(screen.getByRole("button", { name: /save/i }));

    const form = await submittedForm();
    expect(form.get("stationName")).toBe("Other Station");
    expect(form.has("totalCost")).toBe(false);
    expect(form.has("pricePerGallon")).toBe(false);
    expect(form.has("gallons")).toBe(false);
    expect(screen.getByLabelText("Gallons")).toHaveTextContent("12.500");
  });

  it("sends the total, price and derived gallons when the price changes", async () => {
    const user = userEvent.setup();
    renderEdit();

    const price = await screen.findByLabelText("Price per Gallon");
    await user.clear(price);
    await user.type(price, "4000");
    expect(screen.getByLabelText("Gallons")).toHaveTextContent("10.000");
    await user.click(screen.getByRole("button", { name: /save/i }));

    const form = await submittedForm();
    expect(form.get("totalCost")).toBe("40");
    expect(form.get("pricePerGallon")).toBe("4");
    expect(form.get("gallons")).toBe("10");
  });

  it("shows and keeps a deactivated current vehicle, and hides other inactive ones", async () => {
    const user = userEvent.setup();
    const retiredCivic = { ...civic, isActive: false };
    const retiredTruck = { ...sienna, id: "vehicle-3", label: "Old Truck", isActive: false };
    renderEdit([retiredCivic, sienna, retiredTruck]);

    const select = await screen.findByLabelText("Vehicle");
    await waitFor(() => expect(select).toHaveValue(civic.id));
    expect(screen.queryByRole("option", { name: "Old Truck" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect((await submittedForm()).get("vehicleId")).toBe(civic.id);
  });

  it("doesn't send gallons when they can't be calculated", async () => {
    const user = userEvent.setup();
    renderEdit(undefined, { ...fillUp, pricePerGallon: 0 });

    const total = await screen.findByLabelText("Total Price");
    await user.clear(total);
    await user.type(total, "4500");
    await user.click(screen.getByRole("button", { name: /save/i }));

    const form = await submittedForm();
    expect(form.get("totalCost")).toBe("45");
    expect(form.has("gallons")).toBe(false);
  });

  it("shows a failed save inline above the button and keeps the entered values", async () => {
    const user = userEvent.setup();
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockRejectedValue(
      new ApiError("Odometer must be greater than the previous fill-up", 400),
    );
    renderEdit();

    const station = await screen.findByLabelText("Station Name");
    await user.clear(station);
    await user.type(station, "Other Station");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Odometer must be greater than the previous fill-up");
    expect(alert).toHaveFocus();
    expect(alert.closest("form")).not.toBeNull();
    // Inline only: no toast repeats it.
    expect(screen.getAllByText("Odometer must be greater than the previous fill-up")).toHaveLength(1);
    expect(station).toHaveValue("Other Station");
  });

  it("clears the error while the next save runs", async () => {
    const user = userEvent.setup();
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockRejectedValueOnce(new ApiError("Odometer too low", 400));
    mockApiFetch.mockReturnValueOnce(new Promise(() => {}));
    renderEdit();

    await screen.findByLabelText("Station Name");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(await screen.findByRole("button", { name: "Saving..." })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("EditFillUp load states", () => {
  function renderEmpty() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <EditFillUp />
        </ToastProvider>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  it("shows the error panel, not 'not found', when the fill-up fails to load", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockImplementation((url: string) =>
      url.startsWith("/api/vehicles")
        ? Promise.resolve([civic])
        : Promise.reject(new ApiError("Database is unavailable", 500)),
    );
    renderEmpty();

    expect(await screen.findByRole("alert")).toHaveTextContent("Database is unavailable");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("Fill-up not found.")).not.toBeInTheDocument();
  });

  it("says the fill-up was not found for a 404", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockImplementation((url: string) =>
      url.startsWith("/api/vehicles") ? Promise.resolve([civic]) : Promise.reject(new ApiError("", 404)),
    );
    renderEmpty();

    expect(await screen.findByRole("alert")).toHaveTextContent("Fill-up not found.");
  });

  it("shows the error panel instead of the form when the vehicles fail to load", async () => {
    const { ApiError } = await import("@/lib/api");
    mockApiFetch.mockImplementation((url: string) =>
      url.startsWith("/api/vehicles")
        ? Promise.reject(new ApiError("Database is unavailable", 500))
        : Promise.resolve(fillUp),
    );
    renderEmpty();

    expect(await screen.findByRole("alert")).toHaveTextContent("Database is unavailable");
    expect(screen.queryByRole("button", { name: "Save Changes" })).not.toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/Toast";

const mockApiFetch = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

vi.mock("@/lib/geolocation", () => ({
  getCurrentPosition: () => Promise.reject(new Error("no GPS in tests")),
}));

const { default: NewFillUp } = await import("@/routes/NewFillUp");

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const civic = { id: "vehicle-1", year: 2025, make: "Honda", model: "Civic", notes: null, octaneRating: 87, isActive: true, label: "2025 Honda Civic" };

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
  client.setQueryData(["vehicles"], [civic]);
  client.setQueryData(["ynab-config"], { configured: false });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <NewFillUp />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function fillAndSave(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText("Vehicle"), civic.id);
  await user.type(screen.getByLabelText("Odometer (miles)"), "45210");
  await user.type(screen.getByLabelText("Price/Gallon"), "3500");
  await user.type(screen.getByLabelText("Total Price"), "3500");
  await user.type(screen.getByLabelText("Station Name"), "Costco");
  await user.click(screen.getByRole("button", { name: "Save Fill-Up" }));
}

function postedIds(): string[] {
  return mockApiFetch.mock.calls
    .filter((c) => c[0] === "/api/fill-ups" && (c[1] as RequestInit | undefined)?.method === "POST")
    .map((c) => ((c[1] as RequestInit).body as FormData).get("id") as string);
}

describe("NewFillUp idempotency id", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockApiFetch.mockImplementation((url: string, options?: RequestInit) =>
      url === "/api/fill-ups" && options?.method === "POST"
        ? Promise.reject(new Error("Failed to fetch"))
        : Promise.resolve([]),
    );
  });

  it("sends the same id when Save is pressed again after a failed attempt", async () => {
    const user = userEvent.setup();
    renderForm();

    await fillAndSave(user);
    await waitFor(() => expect(postedIds()).toHaveLength(1));
    await user.click(await screen.findByRole("button", { name: "Save Fill-Up" }));
    await waitFor(() => expect(postedIds()).toHaveLength(2));

    const [first, second] = postedIds();
    expect(first).toMatch(UUID_V4);
    expect(second).toBe(first);
  });

  it("uses a different id for a form opened later", async () => {
    const user = userEvent.setup();
    const firstForm = renderForm();
    await fillAndSave(user);
    await waitFor(() => expect(postedIds()).toHaveLength(1));
    firstForm.unmount();

    renderForm();
    await fillAndSave(user);
    await waitFor(() => expect(postedIds()).toHaveLength(2));

    const [first, second] = postedIds();
    expect(second).toMatch(UUID_V4);
    expect(second).not.toBe(first);
  });
});

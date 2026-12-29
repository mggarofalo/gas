import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { findPageAlert, queryPageAlert } from "../pageAlert";
import { QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/Toast";
import { ApiError } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

const mockApiFetch = vi.fn();
const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

const { default: NewFillUp } = await import("@/routes/NewFillUp");

const civic = {
  id: "vehicle-1", year: 2025, make: "Honda", model: "Civic", notes: null,
  octaneRating: 87, isActive: true, label: "2025 Honda Civic",
};

/** Answers the form's lookups, and the create call with `create`. */
function serve(create: () => Promise<unknown>) {
  mockApiFetch.mockImplementation((url: string, options?: RequestInit) => {
    if (url === "/api/fill-ups" && options?.method === "POST") return create();
    if (url === "/api/vehicles") return Promise.resolve([civic]);
    if (url === "/api/settings/ynab") return Promise.resolve({ configured: false });
    return Promise.resolve([]);
  });
}

function created(overrides: Record<string, unknown> = {}) {
  return { id: "fill-up-9", ynabSyncStatus: "none", ynabSyncError: null, ...overrides };
}

function createCalls() {
  return mockApiFetch.mock.calls.filter((c) => c[0] === "/api/fill-ups" && c[1]?.method === "POST");
}

// The app's own client, so mutations run with its defaults.
function renderNew() {
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <NewFillUp />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function fillAndSave(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("option", { name: civic.label });
  await user.selectOptions(screen.getByLabelText(/^Vehicle/), civic.id);
  await user.type(screen.getByLabelText(/^Odometer/), "12000");
  await user.type(screen.getByLabelText(/^Price\/Gallon/), "3000");
  await user.type(screen.getByLabelText(/^Total Price/), "3000");
  await user.type(screen.getByLabelText(/^Station Name/), "Costco");
  await user.click(screen.getByRole("button", { name: "Save Fill-Up" }));
}

describe("NewFillUp save", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
    mockNavigate.mockReset();
    queryClient.clear();
  });

  it("shows the save as pending on the button and sends it once", async () => {
    const user = userEvent.setup();
    serve(() => new Promise(() => {}));
    renderNew();

    await fillAndSave(user);

    const busy = await screen.findByRole("button", { name: "Saving..." });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    expect(busy).toHaveFocus();
    expect(screen.getByLabelText(/^Station Name/)).toBeEnabled();

    await user.click(busy);
    await user.type(screen.getByLabelText(/^Station Name/), "{Enter}");
    expect(createCalls()).toHaveLength(1);
  });

  it("reports success and goes to the list", async () => {
    const user = userEvent.setup();
    serve(() => Promise.resolve(created()));
    renderNew();

    await fillAndSave(user);

    expect(await screen.findByText("Fill-up created")).toBeInTheDocument();
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/fill-ups" });
    expect(screen.queryByText(/YNAB/)).not.toBeInTheDocument();
  });

  it("says when the fill-up reached YNAB", async () => {
    const user = userEvent.setup();
    serve(() => Promise.resolve(created({ ynabSyncStatus: "synced" })));
    renderNew();

    await fillAndSave(user);

    expect(await screen.findByText("Fill-up created")).toBeInTheDocument();
    expect(screen.getByText("Sent to YNAB")).toBeInTheDocument();
  });

  it("says why the YNAB push failed", async () => {
    const user = userEvent.setup();
    serve(() =>
      Promise.resolve(
        created({ ynabSyncStatus: "failed", ynabSyncError: "YNAB API token is invalid or revoked" }),
      ),
    );
    renderNew();

    await fillAndSave(user);

    expect(await screen.findByText("Fill-up created")).toBeInTheDocument();
    const toast = screen.getByText(
      "YNAB sync failed: YNAB API token is invalid or revoked. Retry from the fill-up's page.",
    );
    expect(toast.closest('[role="alert"]')).not.toBeNull();
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/fill-ups" });
  });

  it("says when YNAB has not confirmed the fill-up", async () => {
    const user = userEvent.setup();
    serve(() => Promise.resolve(created({ ynabSyncStatus: "pending" })));
    renderNew();

    await fillAndSave(user);

    expect(
      await screen.findByText(
        "YNAB hasn't confirmed this fill-up yet. Check again from the fill-up's page.",
      ),
    ).toBeInTheDocument();
  });

  it("shows a failed save inline, focused, and stays on the form", async () => {
    const user = userEvent.setup();
    serve(() => Promise.reject(new ApiError("Vehicle not found", 400)));
    renderNew();

    await fillAndSave(user);

    const alert = await findPageAlert();
    expect(alert).toHaveTextContent("Vehicle not found");
    expect(alert).toHaveFocus();
    expect(alert.closest("form")).not.toBeNull();
    expect(screen.getAllByText("Vehicle not found")).toHaveLength(1); // no toast
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Station Name/)).toHaveValue("Costco");
    expect(screen.getByRole("button", { name: "Save Fill-Up" })).not.toHaveAttribute("aria-disabled");
  });

  it("clears the error while the next save runs", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    serve(() =>
      attempt++ === 0 ? Promise.reject(new ApiError("Vehicle not found", 400)) : new Promise(() => {}),
    );
    renderNew();

    await fillAndSave(user);
    await findPageAlert();
    await user.click(screen.getByRole("button", { name: "Save Fill-Up" }));

    await screen.findByRole("button", { name: "Saving..." });
    expect(queryPageAlert()).toBeNull();
  });

  it("fails at once when the server can't be reached, even if the browser says it is offline", async () => {
    const { onlineManager } = await import("@tanstack/react-query");
    const user = userEvent.setup();
    serve(() => Promise.reject(new TypeError("Failed to fetch")));
    renderNew();
    // The connection drops after the form has loaded.
    await screen.findByRole("option", { name: civic.label });
    onlineManager.setOnline(false);
    try {
      await fillAndSave(user);

      expect(await findPageAlert()).toHaveTextContent("Couldn't reach the server");
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Save Fill-Up" })).not.toHaveAttribute("aria-disabled"),
      );
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

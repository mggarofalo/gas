import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider, useToast } from "@/components/Toast";

function TestConsumer() {
  const { toast } = useToast();
  return (
    <div>
      <button onClick={() => toast("Hello")}>Show Info</button>
      <button onClick={() => toast("Success!", "success")}>Show Success</button>
      <button onClick={() => toast("Error!", "error")}>Show Error</button>
    </div>
  );
}

describe("Toast", () => {
  it("throws when useToast is used outside provider", () => {
    // Suppress console.error for expected error
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<TestConsumer />)).toThrow(
      "useToast must be used within ToastProvider",
    );
    spy.mockRestore();
  });

  it("renders a toast when triggered", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    await user.click(screen.getByText("Show Info"));
    expect(screen.getByText("Hello")).toBeInTheDocument();
  });

  it("applies correct color for success toasts", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    await user.click(screen.getByText("Show Success"));
    const toast = screen.getByText("Success!").parentElement!;
    expect(toast.className).toContain("bg-green-700");
    expect(screen.getByRole("status")).toContainElement(toast);
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("applies correct color for error toasts", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    await user.click(screen.getByText("Show Error"));
    const toast = screen.getByText("Error!").parentElement!;
    expect(toast.className).toContain("bg-red-700");
    expect(screen.getByRole("alert")).toContainElement(toast);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("dismisses toast on close button click", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    await user.click(screen.getByText("Show Info"));
    expect(screen.getByText("Hello")).toBeInTheDocument();

    // Click the × close button
    const closeButton = screen.getByText("×");
    await user.click(closeButton);
    expect(screen.queryByText("Hello")).not.toBeInTheDocument();
  });

  it("lets keyboard users reach and dismiss a notification", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );
    await user.click(screen.getByText("Show Info"));
    await user.tab();
    await user.tab();
    await user.tab();
    const dismiss = screen.getByRole("button", { name: "Dismiss notification" });
    expect(dismiss).toHaveFocus();
    expect(dismiss).toHaveAttribute("type", "button");
    await user.keyboard("{Enter}");
    expect(screen.queryByText("Hello")).not.toBeInTheDocument();
  });

  it("auto-dismisses after 4 seconds", () => {
    vi.useFakeTimers();

    const { getByText, queryByText } = render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    // Click button synchronously — fake timers are active
    act(() => {
      getByText("Show Info").click();
    });
    expect(getByText("Hello")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(queryByText("Hello")).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it("has both live regions on the page before any toast, so additions are announced", () => {
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    for (const role of ["status", "alert"]) {
      const region = screen.getByRole(role);
      expect(region).toBeEmptyDOMElement();
      expect(region).toHaveAttribute("aria-atomic", "false");
    }
  });

  it("keeps the regions on the page after the last toast is dismissed", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );
    const alertRegion = screen.getByRole("alert");

    await user.click(screen.getByText("Show Error"));
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));

    expect(screen.queryByText("Error!")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBe(alertRegion);
    expect(alertRegion).toBeEmptyDOMElement();
  });

  it("keeps an error toast until it is dismissed", () => {
    vi.useFakeTimers();
    try {
      const { getByText, queryByText } = render(
        <ToastProvider>
          <TestConsumer />
        </ToastProvider>,
      );

      act(() => {
        getByText("Show Error").click();
        getByText("Show Success").click();
      });
      act(() => {
        vi.advanceTimersByTime(60_000);
      });

      expect(getByText("Error!")).toBeInTheDocument();
      expect(queryByText("Success!")).not.toBeInTheDocument();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sits under the header on a phone and bottom right from sm up, inside the safe area", () => {
    render(
      <ToastProvider>
        <TestConsumer />
      </ToastProvider>,
    );

    const container = screen.getByRole("status").parentElement!;
    expect(container.className).toContain("top-[calc(env(safe-area-inset-top)+4.5rem)]");
    expect(container.className).toContain("sm:top-auto");
    expect(container.className).toContain("sm:bottom-[calc(env(safe-area-inset-bottom)+1rem)]");
  });
});

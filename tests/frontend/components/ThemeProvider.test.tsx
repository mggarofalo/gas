import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider, useTheme } from "@/components/ThemeProvider";

/** A stand-in for the device's colour-scheme preference that tests can flip. */
function installDevicePreference(initiallyDark: boolean) {
  let dark = initiallyDark;
  const listeners = new Set<() => void>();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return dark;
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }),
  });
  return {
    switchTo(scheme: "light" | "dark") {
      dark = scheme === "dark";
      act(() => listeners.forEach((listener) => listener()));
    },
    listenerCount: () => listeners.size,
  };
}

function TestConsumer() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button onClick={() => setTheme("light")}>Light</button>
      <button onClick={() => setTheme("dark")}>Dark</button>
      <button onClick={() => setTheme("system")}>System</button>
    </div>
  );
}

function renderProvider() {
  return render(
    <ThemeProvider>
      <TestConsumer />
    </ThemeProvider>,
  );
}

const htmlIsDark = () => document.documentElement.classList.contains("dark");

describe("ThemeProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("throws when useTheme is used outside provider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<TestConsumer />)).toThrow("useTheme must be used within ThemeProvider");
    spy.mockRestore();
  });

  it("defaults to System and follows a light device", () => {
    installDevicePreference(false);
    renderProvider();

    expect(screen.getByTestId("theme")).toHaveTextContent("system");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(htmlIsDark()).toBe(false);
  });

  it("defaults to System and follows a dark device", () => {
    installDevicePreference(true);
    renderProvider();

    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(htmlIsDark()).toBe(true);
  });

  it("uses the choice stored under gas_theme over the device preference", () => {
    localStorage.setItem("gas_theme", "dark");
    installDevicePreference(false);
    renderProvider();

    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(htmlIsDark()).toBe(true);
  });

  it("falls back to System when the stored value is not a theme", () => {
    localStorage.setItem("gas_theme", "purple");
    installDevicePreference(false);
    renderProvider();

    expect(screen.getByTestId("theme")).toHaveTextContent("system");
  });

  it("stores each choice and applies it to <html>", async () => {
    const user = userEvent.setup();
    installDevicePreference(false);
    renderProvider();

    await user.click(screen.getByText("Dark"));
    expect(localStorage.getItem("gas_theme")).toBe("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(htmlIsDark()).toBe(true);

    await user.click(screen.getByText("Light"));
    expect(localStorage.getItem("gas_theme")).toBe("light");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(htmlIsDark()).toBe(false);

    await user.click(screen.getByText("System"));
    expect(localStorage.getItem("gas_theme")).toBe("system");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(htmlIsDark()).toBe(false);
  });

  it("switches with the device, without a reload, when the theme is System", () => {
    const device = installDevicePreference(false);
    renderProvider();

    device.switchTo("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(htmlIsDark()).toBe(true);

    device.switchTo("light");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(htmlIsDark()).toBe(false);
  });

  it("ignores the device when the theme is Light or Dark", () => {
    localStorage.setItem("gas_theme", "light");
    const device = installDevicePreference(false);
    renderProvider();

    device.switchTo("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(htmlIsDark()).toBe(false);
  });

  it("picks up the device's current preference when switching back to System", async () => {
    const user = userEvent.setup();
    localStorage.setItem("gas_theme", "light");
    const device = installDevicePreference(false);
    renderProvider();

    device.switchTo("dark");
    await user.click(screen.getByText("System"));
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(htmlIsDark()).toBe(true);
  });

  it("stops listening to the device when unmounted", () => {
    const device = installDevicePreference(false);
    const { unmount } = renderProvider();

    expect(device.listenerCount()).toBeGreaterThan(0);
    unmount();
    expect(device.listenerCount()).toBe(0);
  });
});

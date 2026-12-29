import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import { SLOW_AFTER_MS, STALLED_AFTER_MS, useSlowPending } from "@/lib/useSlowPending";
import SlowPendingNotice from "@/components/SlowPendingNotice";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useSlowPending", () => {
  it("is null when nothing is pending", () => {
    const { result } = renderHook(() => useSlowPending(false));
    advance(STALLED_AFTER_MS);
    expect(result.current).toBeNull();
  });

  it("turns slow after 3 seconds and stalled after 15", () => {
    const { result } = renderHook(() => useSlowPending(true));
    advance(SLOW_AFTER_MS - 1);
    expect(result.current).toBeNull();
    advance(1);
    expect(result.current).toBe("slow");
    advance(STALLED_AFTER_MS - SLOW_AFTER_MS - 1);
    expect(result.current).toBe("slow");
    advance(1);
    expect(result.current).toBe("stalled");
  });

  it("resets when the action ends, and starts over for the next one", () => {
    const { result, rerender } = renderHook(({ pending }) => useSlowPending(pending), {
      initialProps: { pending: true },
    });
    advance(STALLED_AFTER_MS);
    expect(result.current).toBe("stalled");

    rerender({ pending: false });
    expect(result.current).toBeNull();

    rerender({ pending: true });
    expect(result.current).toBeNull();
    advance(SLOW_AFTER_MS);
    expect(result.current).toBe("slow");
  });

  it("never turns slow when the action ends first", () => {
    const { result, rerender } = renderHook(({ pending }) => useSlowPending(pending), {
      initialProps: { pending: true },
    });
    advance(SLOW_AFTER_MS - 1);
    rerender({ pending: false });
    advance(STALLED_AFTER_MS);
    expect(result.current).toBeNull();
  });
});

describe("SlowPendingNotice", () => {
  it("is an empty polite status line until the save is slow", () => {
    render(<SlowPendingNotice pending />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toBeEmptyDOMElement();
  });

  it("says the save is still running, then that it is taking long", () => {
    render(<SlowPendingNotice pending />);
    advance(SLOW_AFTER_MS);
    expect(screen.getByRole("status")).toHaveTextContent("Still saving…");
    advance(STALLED_AFTER_MS - SLOW_AFTER_MS);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Taking longer than usual. Keep this page open."
    );
  });

  it("uses a custom first message", () => {
    render(<SlowPendingNotice pending label="Still signing in…" />);
    advance(SLOW_AFTER_MS);
    expect(screen.getByRole("status")).toHaveTextContent("Still signing in…");
  });

  it("empties when the save ends", () => {
    const { rerender } = render(<SlowPendingNotice pending />);
    advance(SLOW_AFTER_MS);
    rerender(<SlowPendingNotice pending={false} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("scrolls into view when its text appears", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      render(<SlowPendingNotice pending />);
      expect(scrollIntoView).not.toHaveBeenCalled();
      advance(SLOW_AFTER_MS);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
    } finally {
      // jsdom has none of its own.
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });
});

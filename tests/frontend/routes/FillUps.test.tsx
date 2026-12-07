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

vi.mock("@/lib/api", () => ({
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

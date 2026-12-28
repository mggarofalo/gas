import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
  isAuthenticated,
  mustResetPassword,
  apiFetch,
  login,
  logout,
  LOGOUT_TIMEOUT_MS,
  refreshAccessToken,
  hasValidAccessToken,
  getTokenExpiry,
  ApiError,
  errorMessage,
  isTransient,
  apiFetchRaw,
  READ_TIMEOUT_MS,
  RequestTimeoutError,
} from "@/lib/api";

// Helper: build a minimal JWT with given payload
function makeJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.fake-sig`;
}

beforeEach(() => {
  localStorage.clear();
});

// --- Token storage ---

describe("token storage", () => {
  it("getAccessToken returns null when empty", () => {
    expect(getAccessToken()).toBeNull();
  });

  it("getRefreshToken returns null when empty", () => {
    expect(getRefreshToken()).toBeNull();
  });

  it("setTokens stores and retrieves tokens", () => {
    setTokens({ accessToken: "acc", refreshToken: "ref" });
    expect(getAccessToken()).toBe("acc");
    expect(getRefreshToken()).toBe("ref");
  });

  it("clearTokens removes both tokens", () => {
    setTokens({ accessToken: "acc", refreshToken: "ref" });
    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});

// --- isAuthenticated ---

describe("isAuthenticated", () => {
  it("returns false when no token", () => {
    expect(isAuthenticated()).toBe(false);
  });

  it("returns true when token is set", () => {
    setTokens({ accessToken: "tok", refreshToken: "ref" });
    expect(isAuthenticated()).toBe(true);
  });
});

// --- hasValidAccessToken / getTokenExpiry ---

describe("hasValidAccessToken", () => {
  it("returns false when no token", () => {
    expect(hasValidAccessToken()).toBe(false);
  });

  it("returns false when access token is past its exp", () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(hasValidAccessToken()).toBe(false);
  });

  it("returns true when access token is unexpired", () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(hasValidAccessToken()).toBe(true);
  });

  it("returns true when token has no exp claim (treat as non-expiring)", () => {
    const token = makeJwt({ sub: "x" });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(hasValidAccessToken()).toBe(true);
  });
});

describe("getTokenExpiry", () => {
  it("returns ms-since-epoch for a JWT with exp", () => {
    const token = makeJwt({ exp: 1700000000 });
    expect(getTokenExpiry(token)).toBe(1700000000 * 1000);
  });

  it("returns null for a malformed token", () => {
    expect(getTokenExpiry("not.a.jwt")).toBeNull();
  });
});

// --- refreshAccessToken ---

describe("refreshAccessToken", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns false when there is no refresh token", async () => {
    expect(await refreshAccessToken()).toBe(false);
  });

  it("sends BOTH accessToken and refreshToken per backend contract", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ accessToken: "new-access", refreshToken: "new-refresh" }),
    });

    const ok = await refreshAccessToken();

    expect(ok).toBe(true);
    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(call[0]).toBe("/api/auth/refresh");
    expect(JSON.parse(call[1]?.body as string)).toEqual({
      accessToken: "old-access",
      refreshToken: "old-refresh",
    });
    expect(getAccessToken()).toBe("new-access");
    expect(getRefreshToken()).toBe("new-refresh");
  });

  it("returns false and does not overwrite tokens on non-ok response", async () => {
    setTokens({ accessToken: "old-access", refreshToken: "old-refresh" });
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
    });

    expect(await refreshAccessToken()).toBe(false);
    expect(getAccessToken()).toBe("old-access");
  });

  it("deduplicates concurrent refreshes", async () => {
    setTokens({ accessToken: "old", refreshToken: "ref" });
    let resolveFetch: ((v: unknown) => void) | null = null;
    globalThis.fetch = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );

    const a = refreshAccessToken();
    const b = refreshAccessToken();
    resolveFetch!({
      ok: true,
      json: () => Promise.resolve({ accessToken: "new", refreshToken: "new-ref" }),
    });

    await Promise.all([a, b]);
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBe(1);
  });
});

// --- mustResetPassword ---

describe("mustResetPassword", () => {
  it("returns false when no token", () => {
    expect(mustResetPassword()).toBe(false);
  });

  it("returns true when the claim is the string \"true\", as the API writes it", () => {
    const token = makeJwt({ must_reset_password: "true", exp: 9999999999 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(mustResetPassword()).toBe(true);
  });

  it("returns false when the claim is the string \"false\"", () => {
    const token = makeJwt({ must_reset_password: "false", exp: 9999999999 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(mustResetPassword()).toBe(false);
  });

  it("returns true when the claim is the boolean true", () => {
    const token = makeJwt({ must_reset_password: true, exp: 9999999999 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(mustResetPassword()).toBe(true);
  });

  it("returns false when JWT has must_reset_password = false", () => {
    const token = makeJwt({ must_reset_password: false, exp: 9999999999 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    expect(mustResetPassword()).toBe(false);
  });

  it("returns false for malformed token", () => {
    setTokens({ accessToken: "not.valid.jwt", refreshToken: "ref" });
    expect(mustResetPassword()).toBe(false);
  });
});

// --- apiFetch ---

describe("apiFetch", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("sets Authorization header from stored token", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ data: 1 }),
    });

    await apiFetch("/api/test");

    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    const headers = call[1]?.headers as Headers;
    expect(headers.get("Authorization")).toBe(`Bearer ${token}`);
  });

  it("sets Content-Type to json by default", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({}),
    });

    await apiFetch("/api/test");

    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    const headers = call[1]?.headers as Headers;
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("returns undefined for 204 No Content", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
    });

    const result = await apiFetch("/api/test");
    expect(result).toBeUndefined();
  });

  it("throws on non-ok response with parsed error message", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({ message: "Bad request" })),
    });

    await expect(apiFetch("/api/test")).rejects.toThrow("Bad request");
  });

  it("throws with raw text when error response is not JSON", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve("Internal Server Error"),
    });

    await expect(apiFetch("/api/test")).rejects.toThrow("Internal Server Error");
  });
});

// --- login ---

describe("login", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("posts credentials and returns tokens", async () => {
    const tokens = { accessToken: "a", refreshToken: "r" };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(tokens),
    });

    const result = await login("user@test.com", "pass");

    expect(result).toEqual(tokens);
    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(call[0]).toBe("/api/auth/login");
    expect(JSON.parse(call[1]?.body as string)).toEqual({
      email: "user@test.com",
      password: "pass",
    });
  });

  it("throws on failed login with parsed message", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      text: () => Promise.resolve(JSON.stringify({ message: "Invalid credentials" })),
    });

    await expect(login("user@test.com", "wrong")).rejects.toThrow("Invalid credentials");
  });
});

// --- logout ---

describe("logout", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("posts to /api/auth/logout with the access token, then clears the session", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });

    await logout();

    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(call[0]).toBe("/api/auth/logout");
    expect(call[1]?.method).toBe("POST");
    expect((call[1]?.headers as Headers).get("Authorization")).toBe(`Bearer ${token}`);
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it("refreshes an expired access token first, so the newest refresh token is revoked", async () => {
    const expired = makeJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
    const fresh = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: expired, refreshToken: "old-ref" });
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ accessToken: fresh, refreshToken: "new-ref" }),
      })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    await logout();

    const calls = vi.mocked(globalThis.fetch).mock.calls;
    expect(calls[0][0]).toBe("/api/auth/refresh");
    expect(calls[1][0]).toBe("/api/auth/logout");
    expect((calls[1][1]?.headers as Headers).get("Authorization")).toBe(`Bearer ${fresh}`);
    expect(getRefreshToken()).toBeNull();
  });

  it("still clears the session when the request fails", async () => {
    const token = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    setTokens({ accessToken: token, refreshToken: "ref" });
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(logout()).resolves.toBeUndefined();

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it("clears the session after the deadline when the refresh hangs, and a late refresh doesn't restore it", async () => {
    vi.useFakeTimers();
    try {
      const expired = makeJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
      setTokens({ accessToken: expired, refreshToken: "old-ref" });
      let finishRefresh: (value: unknown) => void = () => {};
      globalThis.fetch = vi.fn().mockReturnValue(
        new Promise((resolve) => {
          finishRefresh = resolve;
        }),
      );

      const done = logout();
      await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
      await done;

      expect(getAccessToken()).toBeNull();
      expect(getRefreshToken()).toBeNull();

      finishRefresh({
        ok: true,
        json: () => Promise.resolve({ accessToken: "late", refreshToken: "late-ref" }),
      });
      await vi.runAllTimersAsync();

      expect(getAccessToken()).toBeNull();
      expect(getRefreshToken()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends nothing when there is no session", async () => {
    globalThis.fetch = vi.fn();

    await logout();

    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

// --- Error classification ---

describe("errorMessage", () => {
  it("uses the server's message from an ApiError", () => {
    expect(errorMessage(new ApiError("Odometer too low", 400), "Failed")).toBe(
      "Odometer too low"
    );
  });

  it("maps a fetch network failure to the unreachable message", () => {
    expect(errorMessage(new TypeError("Failed to fetch"), "Failed")).toBe(
      "Couldn't reach the server"
    );
  });

  it("uses the fallback for an empty message", () => {
    expect(errorMessage(new ApiError("", 500), "Failed to save")).toBe(
      "Failed to save"
    );
  });

  it("uses the fallback for a value that is not an Error", () => {
    expect(errorMessage("boom", "Failed to save")).toBe("Failed to save");
  });
});

describe("isTransient", () => {
  it.each([500, 502, 503, 408, 429])("treats %i as transient", (status) => {
    expect(isTransient(new ApiError("x", status))).toBe(true);
  });

  it.each([400, 401, 403, 404, 409, 422])("treats %i as permanent", (status) => {
    expect(isTransient(new ApiError("x", status))).toBe(false);
  });

  it("treats a network failure as transient", () => {
    expect(isTransient(new TypeError("Failed to fetch"))).toBe(true);
  });
});

// --- Read timeout ---

describe("read timeout", () => {
  const originalFetch = globalThis.fetch;

  /** A fetch that never answers, but rejects like the real one when aborted. */
  function stalledFetch() {
    return vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError"))
          );
        })
    );
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it("aborts a GET that has not answered after 20 seconds", async () => {
    globalThis.fetch = stalledFetch() as unknown as typeof fetch;

    const result = apiFetch("/api/fill-ups").catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
    const signal = vi.mocked(globalThis.fetch).mock.calls[0][1]!.signal!;
    expect(signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const err = await result;
    expect(signal.aborted).toBe(true);
    expect(err).toBeInstanceOf(RequestTimeoutError);
    expect(errorMessage(err, "Failed")).toBe("The server took too long to respond");
  });

  it("leaves a GET that answers in time alone", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ ok: 1 }),
    });

    await expect(apiFetch("/api/fill-ups")).resolves.toEqual({ ok: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("passes a network failure through unchanged", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(apiFetch("/api/fill-ups")).rejects.toBeInstanceOf(TypeError);
  });

  it.each(["POST", "PUT", "DELETE"])("never aborts a %s", async (method) => {
    globalThis.fetch = stalledFetch() as unknown as typeof fetch;

    let settled = false;
    void apiFetch("/api/fill-ups", { method }).then(
      () => (settled = true),
      () => (settled = true)
    );
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS * 10);

    expect(vi.mocked(globalThis.fetch).mock.calls[0][1]?.signal).toBeUndefined();
    expect(settled).toBe(false);
  });

  it("never aborts a raw download", async () => {
    globalThis.fetch = stalledFetch() as unknown as typeof fetch;

    void apiFetchRaw("/api/fill-ups/1/receipt").catch(() => {});
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS * 10);

    expect(vi.mocked(globalThis.fetch).mock.calls[0][1]?.signal).toBeUndefined();
  });
});

import { forgetRememberedPosition } from "./geolocation";
import type { AuthTokens } from "./types";

/** Error thrown for non-OK API responses; carries the HTTP status for retry decisions. */
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** How long a JSON read may go unanswered before it is aborted. */
export const READ_TIMEOUT_MS = 20_000;

/** Thrown when a JSON read got no answer within READ_TIMEOUT_MS. */
export class RequestTimeoutError extends Error {
  constructor() {
    super("The server took too long to respond");
    this.name = "RequestTimeoutError";
  }
}

/** 4xx responses are permanent (validation, auth); network errors and 5xx/408/429 are worth retrying. */
export function isTransient(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status >= 500 || err.status === 408 || err.status === 429;
  }
  // fetch() rejects with TypeError on network failure
  return true;
}

/**
 * The message to show for a failed API call: the server's own message, the
 * unreachable message when fetch() itself failed (it rejects with a
 * TypeError), otherwise `fallback`.
 */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof TypeError) return "Couldn't reach the server";
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const ACCESS_TOKEN_KEY = "gas_access_token";
const REFRESH_TOKEN_KEY = "gas_refresh_token";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setTokens(tokens: AuthTokens): void {
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  // The remembered GPS fix belongs to whoever was signed in.
  forgetRememberedPosition();
}

export function isAuthenticated(): boolean {
  return !!getAccessToken();
}

/** Decode JWT payload to check expiration. Returns ms since epoch, or null. */
export function getTokenExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True iff a current access token exists AND is not past its expiry. */
export function hasValidAccessToken(): boolean {
  const token = getAccessToken();
  if (!token) return false;
  const expiry = getTokenExpiry(token);
  return expiry == null || expiry > Date.now();
}

function getTokenClaim<T>(token: string, claim: string): T | null {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload[claim] ?? null;
  } catch {
    return null;
  }
}

/** The API writes this claim as the string "true"/"false"; accept a boolean too. */
export function mustResetPassword(): boolean {
  const token = getAccessToken();
  if (!token) return false;
  const claim = getTokenClaim<string | boolean>(token, "must_reset_password");
  return claim === true || claim === "true";
}

/** Module-level promise for deduplicating concurrent refresh calls */
let refreshPromise: Promise<boolean> | null = null;

export function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  const p = (async () => {
    try {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken();
      if (!accessToken || !refreshToken) return false;

      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, refreshToken }),
      });

      if (!res.ok) return false;

      const data: AuthTokens = await res.json();
      // The session was cleared or replaced while this was in flight
      // (for example by logout); don't bring the old one back.
      if (getRefreshToken() !== refreshToken) return false;
      setTokens(data);
      return true;
    } catch {
      return false;
    }
  })();

  refreshPromise = p;
  // Clear after the assignment is visible, so dedup correctly releases.
  void p.finally(() => {
    if (refreshPromise === p) refreshPromise = null;
  });
  return p;
}

/** Proactively refresh if token expires within 60 seconds */
async function ensureFreshToken(): Promise<void> {
  const token = getAccessToken();
  if (!token) return;

  const expiry = getTokenExpiry(token);
  if (expiry && expiry - Date.now() < 60_000) {
    await refreshAccessToken();
  }
}

export async function apiFetchRaw(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  await ensureFreshToken();

  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let res = await fetch(url, { ...options, headers });

  // On 401, try refreshing and retrying once
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      const newToken = getAccessToken();
      if (newToken) {
        headers.set("Authorization", `Bearer ${newToken}`);
      }
      res = await fetch(url, { ...options, headers });
    }

    if (res.status === 401) {
      clearTokens();
      window.location.href = "/login";
      throw new ApiError("Unauthorized", 401);
    }
  }

  if (!res.ok) {
    const body = await res.text();
    let message: string;
    try {
      const json = JSON.parse(body);
      message = json.message || json.error || body;
    } catch {
      message = body;
    }
    throw new ApiError(message, res.status);
  }

  return res;
}

/**
 * Call the API and parse its JSON. A read (GET) is aborted after
 * READ_TIMEOUT_MS. A write never is: aborting it would not stop the server,
 * and the person would send it again.
 */
export async function apiFetch<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const isRead = (options.method ?? "GET").toUpperCase() === "GET";
  if (!isRead) return parseJson<T>(await apiFetchRaw(url, options));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), READ_TIMEOUT_MS);
  try {
    const res = await apiFetchRaw(url, { ...options, signal: controller.signal });
    return await parseJson<T>(res);
  } catch (err) {
    if (controller.signal.aborted) throw new RequestTimeoutError();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function parseJson<T>(res: Response): Promise<T> {
  // Handle 204 No Content
  if (res.status === 204) return Promise.resolve(undefined as T);
  return res.json();
}

/** How long signing out waits for the server before clearing the session anyway. */
export const LOGOUT_TIMEOUT_MS = 5_000;

/**
 * Sign out: ask the API to revoke the refresh token (best effort), then clear
 * the local session. Goes through apiFetchRaw so an expired access token is
 * refreshed first and the newest refresh token is the one revoked. The
 * deadline covers the whole attempt, refresh included.
 */
export async function logout(): Promise<void> {
  try {
    if (getAccessToken()) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS);
      });
      try {
        await Promise.race([
          apiFetchRaw("/api/auth/logout", { method: "POST" }),
          deadline,
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    // Signing out locally must not depend on the server.
  } finally {
    clearTokens();
  }
}

/** Login - does not use apiFetch since we don't have a token yet */
export async function login(
  email: string,
  password: string
): Promise<AuthTokens> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const body = await res.text();
    let message: string;
    try {
      const json = JSON.parse(body);
      message = json.message || json.error || body;
    } catch {
      message = body;
    }
    throw new Error(message);
  }

  return res.json();
}

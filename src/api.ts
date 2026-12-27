import { getAccessToken, refreshSession } from "./auth.js";

const DEFAULT_BASE = "https://www.buildpredictiq.com.au";

export function apiBase(): string {
  // Use the www host: buildpredictiq.com.au redirects to it, and fetch drops the
  // Authorization header when a redirect changes host.
  return (process.env.BPIQ_API_URL || DEFAULT_BASE)
    .replace(/\/+$/, "")
    .replace(/^https?:\/\/buildpredictiq\.com\.au$/i, DEFAULT_BASE);
}

export interface ApiRequestInit {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  headers?: Record<string, string>;
}

/**
 * Thin HTTP client: attaches Supabase JWT (if present) and retries ONCE on 401
 * after refreshing the session.
 */
export async function apiFetch<T = unknown>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const url = `${apiBase()}${path.startsWith("/") ? path : `/${path}`}`;

  const doFetch = async (): Promise<Response> => {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json",
      ...(init.headers ?? {}),
    };
    const token = getAccessToken();
    if (token) headers.authorization = `Bearer ${token}`;
    return fetch(url, {
      method: init.method ?? "POST",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  };

  let res = await doFetch();
  if (res.status === 401) {
    const refreshed = await refreshSession();
    if (refreshed) res = await doFetch();
  }

  const text = await res.text();
  let payload: unknown = text;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      /* non-JSON — keep as text */
    }
  }

  if (!res.ok) {
    const message =
      (payload && typeof payload === "object" && "error" in (payload as any)
        ? String((payload as any).error)
        : null) ?? `HTTP ${res.status} ${res.statusText}`;
    const err = new Error(`[${res.status}] ${message}`);
    (err as any).status = res.status;
    (err as any).body = payload;
    throw err;
  }

  return payload as T;
}

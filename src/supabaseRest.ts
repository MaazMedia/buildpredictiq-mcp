import { getAccessToken, refreshSession } from "./auth.js";

/** Read a Supabase table as the signed-in user, so row level security applies. */
export async function selectRows<T>(table: string, params: Record<string, string>): Promise<T[]> {
  const base = process.env.BPIQ_SUPABASE_URL;
  const anonKey = process.env.BPIQ_SUPABASE_ANON_KEY;
  if (!base || !anonKey) throw new Error("BPIQ_SUPABASE_URL and BPIQ_SUPABASE_ANON_KEY must be set.");
  if (!getAccessToken()) throw new Error("Not signed in. Call sign_in first.");

  const url = new URL(`${base.replace(/\/+$/, "")}/rest/v1/${table}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const send = () =>
    fetch(url, {
      headers: { apikey: anonKey, Authorization: `Bearer ${getAccessToken()}`, Accept: "application/json" },
    });
  let res = await send();
  if (res.status === 401 && (await refreshSession())) res = await send();
  if (!res.ok) throw new Error(`Supabase ${table} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T[];
}

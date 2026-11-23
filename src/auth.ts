import { createClient, type SupabaseClient, type Session } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.BPIQ_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.BPIQ_SUPABASE_ANON_KEY ?? "";

let client: SupabaseClient | null = null;

/**
 * Lazily construct the Supabase client. We don't throw on import because
 * `tools/list` must work even when the server was started with placeholder env.
 */
export function supabase(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "BPIQ_SUPABASE_URL and BPIQ_SUPABASE_ANON_KEY must be set in the environment."
    );
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

let currentSession: Session | null = null;

export function getSession(): Session | null {
  return currentSession;
}

export function getAccessToken(): string | null {
  return currentSession?.access_token ?? null;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
  currentSession = data.session;
  return {
    userId: data.user?.id ?? null,
    email: data.user?.email ?? null,
    expiresAt: data.session?.expires_at ?? null,
  };
}

export async function signOut() {
  try {
    if (currentSession) await supabase().auth.signOut();
  } finally {
    currentSession = null;
  }
}

export async function refreshSession(): Promise<boolean> {
  if (!currentSession?.refresh_token) return false;
  const { data, error } = await supabase().auth.refreshSession({
    refresh_token: currentSession.refresh_token,
  });
  if (error || !data.session) return false;
  currentSession = data.session;
  return true;
}

export function whoami() {
  if (!currentSession) return { authenticated: false as const };
  return {
    authenticated: true as const,
    userId: currentSession.user?.id ?? null,
    email: currentSession.user?.email ?? null,
    expiresAt: currentSession.expires_at ?? null,
  };
}

/** Optional auto sign-in driven by env (BPIQ_EMAIL/BPIQ_PASSWORD). */
export async function maybeAutoSignIn(): Promise<void> {
  const email = process.env.BPIQ_EMAIL;
  const password = process.env.BPIQ_PASSWORD;
  if (!email || !password) return;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  try {
    await signIn(email, password);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[buildpredict-mcp] auto sign-in failed:", (err as Error).message);
  }
}

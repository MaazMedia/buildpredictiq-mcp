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

export function requireSignIn(): void {
  if (!getAccessToken()) throw new Error("Not signed in. Call sign_in with your BuildPredictIQ email and password first.");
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

/**
 * Install a pre-minted JWT (and user hints) as the active session WITHOUT
 * calling Supabase. Mirrors ADSIQ_BOOTSTRAP_JWT in adsiq-mcp.
 */
export function installBootstrapJwt(opts: {
  jwt: string;
  userId?: string | null;
  email?: string | null;
  expiresAt?: number | null;
}) {
  currentSession = {
    access_token: opts.jwt,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: opts.expiresAt ?? Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "",
    user: {
      id: opts.userId ?? "bootstrap",
      email: opts.email ?? undefined,
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
      created_at: new Date().toISOString(),
    } as unknown as Session["user"],
  } as unknown as Session;
}

/**
 * Optional bootstrap: prefers a pre-minted JWT (BPIQ_BOOTSTRAP_JWT) over
 * password login (BPIQ_EMAIL / BPIQ_PASSWORD). Either path is best-effort
 * so tools/list keeps working even when auth is misconfigured.
 */
export async function maybeAutoSignIn(): Promise<void> {
  const bootJwt = process.env.BPIQ_BOOTSTRAP_JWT;
  const bootEmail = process.env.BPIQ_BOOTSTRAP_EMAIL ?? null;
  const bootUserId = process.env.BPIQ_BOOTSTRAP_USER_ID ?? null;
  if (bootJwt) {
    installBootstrapJwt({ jwt: bootJwt, userId: bootUserId, email: bootEmail });
    // eslint-disable-next-line no-console
    console.error(
      `[buildpredictiq-mcp] bootstrapped session for ${bootEmail ?? "<unknown>"}`,
    );
    return;
  }
  const email = process.env.BPIQ_EMAIL;
  const password = process.env.BPIQ_PASSWORD;
  if (!email || !password) return;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return;
  try {
    await signIn(email, password);
    // eslint-disable-next-line no-console
    console.error(`[buildpredictiq-mcp] signed in as ${email}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[buildpredictiq-mcp] auto sign-in failed:", (err as Error).message);
  }
}

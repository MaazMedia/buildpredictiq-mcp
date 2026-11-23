import { apiFetch, apiBase } from "../api.js";
import { getSession } from "../auth.js";

interface CheckoutResponse {
  url: string | null;
  sessionId: string;
}

/**
 * POST /api/create-checkout-session
 * The server expects { priceId, email, userId } — we derive email/userId from
 * the active Supabase session so callers only pass planId (the Stripe price ID).
 */
export async function createCheckoutSession(planId: string): Promise<CheckoutResponse> {
  const session = getSession();
  if (!session?.user) {
    throw new Error("Not signed in. Call sign_in first so we can attach userId/email.");
  }
  const body = {
    priceId: planId,
    email: session.user.email,
    userId: session.user.id,
  };
  return apiFetch<CheckoutResponse>("/api/create-checkout-session", {
    method: "POST",
    body,
  });
}

interface VerifyPaymentResponse {
  success: boolean;
  message?: string;
  amount?: number;
  error?: string;
}

/** POST /api/verify-payment */
export async function verifyPayment(input: {
  sessionId: string;
  userId: string;
  email: string;
}): Promise<VerifyPaymentResponse> {
  return apiFetch<VerifyPaymentResponse>("/api/verify-payment", {
    method: "POST",
    body: input,
  });
}

/**
 * Read-only description of the Stripe webhook endpoint exposed by BuildPredict.
 * Does NOT forward or invoke anything; purely informational for operators.
 */
export function stripeWebhookInfo() {
  return {
    url: `${apiBase()}/api/stripe-webhook`,
    method: "POST",
    expectedEvents: [
      "checkout.session.completed",
      "checkout.session.expired",
      "charge.refunded",
    ],
    signatureHeader: "stripe-signature",
    secretEnvVar: "STRIPE_WEBHOOK_SECRET",
    notes:
      "Configure this URL in the Stripe Dashboard. The MCP server does not forward webhooks; this helper only reports the endpoint contract.",
  };
}

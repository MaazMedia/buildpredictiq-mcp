import { apiFetch, apiBase } from "../api.js";
import { requireSignIn } from "../auth.js";

interface CheckoutResponse {
  url: string | null;
  sessionId: string;
}

/** POST /api/create-checkout-session. The API takes the buyer from the access token. */
export async function createCheckoutSession(planId: string): Promise<CheckoutResponse> {
  requireSignIn();
  return apiFetch<CheckoutResponse>("/api/create-checkout-session", {
    method: "POST",
    body: { priceId: planId },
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
}): Promise<VerifyPaymentResponse> {
  requireSignIn();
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

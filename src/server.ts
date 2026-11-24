import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema as zodToJsonSchemaRaw } from "./zodJson.js";
import type { ZodTypeAny } from "zod";

// Cast to the exact shape the MCP SDK wants (object schemas with required literals).
const zodToJsonSchema = (schema: ZodTypeAny): Tool["inputSchema"] =>
  zodToJsonSchemaRaw(schema) as unknown as Tool["inputSchema"];

import {
  AnalyzeRiskInput,
  CheckoutInput,
  SignInInput,
  VerifyPaymentInput,
} from "./schemas.js";
import { signIn, signOut, whoami } from "./auth.js";
import { analyzeRisk } from "./tools/risk.js";
import { listProjects } from "./tools/projects.js";
import {
  createCheckoutSession,
  stripeWebhookInfo,
  verifyPayment,
} from "./tools/billing.js";

const TOOLS: Tool[] = [
  {
    name: "sign_in",
    description:
      "Sign in to BuildPredict via Supabase (email + password). Stores the JWT in-memory for subsequent calls.",
    inputSchema: zodToJsonSchema(SignInInput),
  },
  {
    name: "sign_out",
    description: "Clear the in-memory Supabase session.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "whoami",
    description: "Return the current session's user id, email, and expiry (or unauthenticated).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_projects",
    description:
      "List the signed-in user's construction project risk analyses (projects) with their risk scores and bands, sorted highest-risk first.",
    inputSchema: {
      type: "object",
      properties: { limit: { type: "number", description: "Max rows (default 25)." } },
      additionalProperties: false,
    },
  },
  {
    name: "analyze_risk",
    description:
      "Run a BuildPredict risk analysis against POST /api/analyze-risk. Returns { markdown, sources }.",
    inputSchema: zodToJsonSchema(AnalyzeRiskInput),
  },
  {
    name: "create_checkout_session",
    description:
      "Create a Stripe checkout session for the signed-in user. planId maps to the Stripe price ID. Returns { url, sessionId }.",
    inputSchema: zodToJsonSchema(CheckoutInput),
  },
  {
    name: "verify_payment",
    description:
      "Verify a Stripe checkout session and grant access via POST /api/verify-payment.",
    inputSchema: zodToJsonSchema(VerifyPaymentInput),
  },
  {
    name: "stripe_webhook_info",
    description:
      "Read-only: describe the BuildPredict Stripe webhook URL and the events it expects. Does not forward anything.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

function toContent(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

function toError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: "text" as const, text: `Error: ${message}` }],
  };
}

export function createServer(): Server {
  const server = new Server(
    { name: "buildpredict-mcp", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const { name, arguments: args = {} } = req.params;
    try {
      switch (name) {
        case "sign_in": {
          const parsed = SignInInput.parse(args);
          return toContent(await signIn(parsed.email, parsed.password));
        }
        case "sign_out": {
          await signOut();
          return toContent({ ok: true });
        }
        case "whoami":
          return toContent(whoami());
        case "list_projects": {
          const limit = typeof (args as any).limit === "number" ? (args as any).limit : undefined;
          return toContent(await listProjects(limit));
        }
        case "analyze_risk": {
          const parsed = AnalyzeRiskInput.parse(args);
          return toContent(await analyzeRisk(parsed));
        }
        case "create_checkout_session": {
          const parsed = CheckoutInput.parse(args);
          return toContent(await createCheckoutSession(parsed.planId));
        }
        case "verify_payment": {
          const parsed = VerifyPaymentInput.parse(args);
          return toContent(await verifyPayment(parsed));
        }
        case "stripe_webhook_info":
          return toContent(stripeWebhookInfo());
        default:
          return toError(new Error(`Unknown tool: ${name}`));
      }
    } catch (err) {
      return toError(err);
    }
  });

  return server;
}

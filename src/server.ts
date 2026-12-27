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
  ListProjectsInput,
  ProjectIdInput,
  SignInInput,
  VerifyPaymentInput,
} from "./schemas.js";
import { signIn, signOut, whoami } from "./auth.js";
import { analyzeRisk } from "./tools/risk.js";
import { getProject, getUsage, listProjects } from "./tools/projects.js";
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
    name: "get_usage",
    description:
      "Show the signed-in user's plan and how many analyses are left. Call this before analyze_risk.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_projects",
    description:
      "List the signed-in user's saved construction risk analyses, newest first, with the probability and impact of each risk.",
    inputSchema: zodToJsonSchema(ListProjectsInput),
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_project",
    description: "Get one saved analysis in full, including the report text. Use an id from list_projects.",
    inputSchema: zodToJsonSchema(ProjectIdInput),
    annotations: { readOnlyHint: true },
  },
  {
    name: "analyze_risk",
    description:
      "Run a full BuildPredictIQ risk analysis for an Australian construction project. Returns { risks, markdown, sources }. Uses one analysis from the signed-in user's plan, saves the report to their account, and can take a few minutes.",
    inputSchema: zodToJsonSchema(AnalyzeRiskInput),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
      "Check a paid Stripe checkout session that belongs to the signed-in user and turn on the plan it bought. Safe to repeat.",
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
    { name: "buildpredictiq-mcp", version: "0.2.0" },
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
        case "get_usage":
          return toContent(await getUsage());
        case "list_projects":
          return toContent(await listProjects(ListProjectsInput.parse(args).limit));
        case "get_project":
          return toContent(await getProject(ProjectIdInput.parse(args).id));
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

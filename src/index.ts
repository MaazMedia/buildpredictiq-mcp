#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";
import { maybeAutoSignIn } from "./auth.js";

async function main() {
  await maybeAutoSignIn();
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // eslint-disable-next-line no-console
  console.error("[buildpredictiq-mcp] ready on stdio");
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("[buildpredictiq-mcp] fatal:", err);
  process.exit(1);
});

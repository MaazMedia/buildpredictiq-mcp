# buildpredictiq-mcp

Model Context Protocol server for [BuildPredictIQ](https://www.buildpredictiq.com.au) — construction project risk analysis. This package is a thin client that calls the hosted BuildPredictIQ REST API; it does not duplicate any business logic.

## Install

Needs Node 20 or newer. The package is not on npm yet, so install it from GitHub:

```bash
git clone https://github.com/MaazMedia/buildpredictiq-mcp.git
cd buildpredictiq-mcp
npm install        # also builds dist/
```

## Connect it to an AI app

Every app needs the same command and settings. Use the full path to your copy of the folder.

**Claude Code**

```bash
claude mcp add buildpredictiq \
  -e BPIQ_SUPABASE_URL=https://YOUR-PROJECT.supabase.co \
  -e BPIQ_SUPABASE_ANON_KEY=YOUR_ANON_KEY \
  -- node /full/path/buildpredictiq-mcp/dist/index.js
```

**Claude Desktop** (Settings, Developer, Edit Config) and **Cursor** (`~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "buildpredictiq": {
      "command": "node",
      "args": ["/full/path/buildpredictiq-mcp/dist/index.js"],
      "env": {
        "BPIQ_SUPABASE_URL": "https://YOUR-PROJECT.supabase.co",
        "BPIQ_SUPABASE_ANON_KEY": "YOUR_ANON_KEY",
        "BPIQ_EMAIL": "you@example.com",
        "BPIQ_PASSWORD": "your BuildPredictIQ password"
      }
    }
  }
}
```

Restart the app afterwards. The password is stored as plain text in that file. To avoid that, leave out the last two lines and ask the AI to call `sign_in`; the password is then part of that chat.

ChatGPT and claude.ai in a browser cannot run a local program. They need the hosted server at `/mcp` on the BuildPredictIQ website, documented in that repo's README.

## Configure

Set the following environment variables (required unless noted):

| Variable                  | Purpose                                                     |
|---------------------------|-------------------------------------------------------------|
| `BPIQ_API_URL`            | Base URL (default `https://www.buildpredictiq.com.au`)        |
| `BPIQ_SUPABASE_URL`       | Supabase project URL                                        |
| `BPIQ_SUPABASE_ANON_KEY`  | Supabase anon key                                           |
| `BPIQ_EMAIL`              | *(optional)* Auto-sign-in email                             |
| `BPIQ_PASSWORD`           | *(optional)* Auto-sign-in password                          |

## Try it

> Check how many analyses I have left, then run a risk analysis for a 12-storey apartment build in Parramatta, $40M, 24 months. Which risk should we price first?

`analyze_risk` uses one analysis from the plan and can take a few minutes.

## Tools

| Tool                      | Description                                                            |
|---------------------------|------------------------------------------------------------------------|
| `sign_in`                 | Sign in via Supabase (email + password). JWT held in memory.           |
| `sign_out`                | Clear the in-memory session.                                           |
| `whoami`                  | Report the active session.                                             |
| `get_usage`               | Plan and analyses left.                                                |
| `list_projects`           | Saved analyses with the probability and impact of each risk.           |
| `get_project`             | One saved analysis with its full report.                               |
| `analyze_risk`            | Run an analysis. Returns `{ risks, markdown, sources }`.               |
| `create_checkout_session` | POST `/api/create-checkout-session` (requires signed-in user).         |
| `verify_payment`          | POST `/api/verify-payment`.                                            |
| `stripe_webhook_info`     | Read-only: describes the webhook URL + expected events.                |

The server attaches the Supabase JWT as `Authorization: Bearer <token>` on every outbound call and transparently retries once after refreshing on a 401.

## Develop

```bash
npm install
npm run build      # tsc → dist/
npm run dev        # tsx src/index.ts (stdio)
npm test           # real MCP client against a mock API
npm start          # node dist/index.js
```

## License

MIT © 2026 Alexander / PresciaIQ

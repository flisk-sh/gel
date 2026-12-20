# MCP connectors: what directories check, and how to tell a real fault from a missing scan

Lessons from the Flisk connectors (Real Package, Actions Pin Check, Link Preview Check, Email Domain Score, Still Supported) after [Tedix](https://tedix.dev/apps/) listed three of them at 42/100 with "Connector evidence: Not verified" in December 2026. None of the endpoints was broken. Read this before you change a server because a directory gives it a low score.

## Before you fix anything, run the directory's own client

A directory saying "cannot verify this MCP endpoint" does not mean the endpoint fails. Check it the way the directory does:

1. Find the client it scans with. Tedix is open source ([tedix-hq/tedix](https://github.com/tedix-hq/tedix)): its scanner is `apps/api/src/lib/mcp-client-connect.ts`, built on `@modelcontextprotocol/client` with `versionNegotiation: { mode: "auto" }`, user agent `tedix-mcp-scanner/1.0`, and every GET answered locally with 405.
2. Install that client at the same version (Tedix pins it in its root `package.json`) in a scratch folder and connect to `https://<host>/mcp`. Print each request's `MCP-Protocol-Version` and `Mcp-Method` headers and the status code, then call `listTools()`.
3. Also call every list the server advertises in `capabilities` (`resources/list`, `resources/templates/list`, `prompts/list`). Tedix reads each advertised list, and one that errors is recorded as a failed method even when `tools/list` works.
4. If the connection, `tools/list` and every advertised list succeed, the transport and the lists are fine: look for the cause in the directory's data. This rules out only what the client checked. It says nothing about tool calls, rate limits under real traffic, or a WAF rule that treats the directory's IP addresses differently from yours.

## Read the status before the score

On Tedix, the status says which kind of problem it is:

| Status on the page | Endpoint health | What it means |
| --- | --- | --- |
| Not Checked (`unknown`) | 5/10 | never scanned. Nothing to fix on the server: new listings wait for Tedix's scheduled scan |
| `healthy` | 10/10 | scanned, tools listed |
| `requires_auth` | 6/10 | a 401/403 or an auth error from JSON-RPC. Expected for OAuth connectors |
| `blocked` | 4/10 | a 403 that looks like a WAF (Cloudflare, CloudFront, Akamai). Check Bot Fight Mode and WAF rules on the zone |
| `unhealthy` | 2/10 | the scan failed (timeout, DNS, TLS, a protocol error). This one is a real server fault |

"Current MCP inventory reports 0 tools" next to "Not Checked" means not yet scanned, not that the server has no tools.

## What a Claude-directory listing can and cannot score

Tedix imports Claude connectors from Anthropic's MCP registry (`transformClaudeServerEntry` in `apps/api/src/workflows/catalog-sync-claude-metadata.ts`). That import never fills **example prompts**, **keywords** or **screenshots**: only ChatGPT app listings carry them. A Claude-only connector gets 0/20, 0/15 and at most 8/20 (logo only) there whatever it publishes. Do not add prompts, keywords or screenshot pages to the server for this. Ask the directory to import them instead.

The parts the publisher controls:

- **Description** (20/20 from 140 characters): the Claude directory description. Lead with what a person asks for.
- **Tool metadata** (20 points): 6 for 1 to 4 tools, 10 for 5 or more, plus up to 10 for the share of tools whose description is at least 20 characters. Every tool needs a real description. Do not split one tool into five to reach the higher tier: the model picks tools by name and description, and padding makes it pick worse.
- **Endpoint health** (10 points): see the table above.
- **Logo** (8 points): an https image URL (`.svg`, `.png`, ...). An icon URL that is a web page falls back to a Google favicon.

Two more parts score without any work: **category** (5 points, set by the directory) and **freshness** (15 points while the listing was synced in the last 7 days).

Tedix adds the eight parts, out of 125 (20 description, 20 example prompts, 15 keywords, 5 category, 20 tool metadata, 20 visual assets, 10 health, 15 freshness), and shows the share as the score out of 100. Before a scan, a Claude-only listing with one tool has 20 + 5 + 0 + 8 + 5 + 15 = 53 of 125, which shows as 42. After a healthy scan it has 20 + 5 + 16 + 8 + 10 + 15 = 74 of 125, about 59. With five or more described tools it is 78, about 62. That is the ceiling for a Claude-only listing until the directory imports more fields.

## Server behavior that passes every scanner we tested

What the Flisk connectors do (see `src/core/mcp.ts` in `flisk-sh/real-package`):

- **Speak both eras.** Answer `server/discover` (2026-07-28, stateless: `supportedVersions`, `capabilities`, `instructions`, `_meta["io.modelcontextprotocol/serverInfo"]`) and `initialize` for 2025-06-18, 2025-03-26 and 2024-11-05. Clients in `auto` mode try `server/discover` first and fall back to `initialize`.
- **Answer only POST on `/mcp`.** With no event stream and no session, GET and DELETE get 405 with `Allow: POST`. The spec allows that, and scanners expect it.
- **Advertise only what you serve.** Tedix calls `resources/list`, `resources/templates/list` and `prompts/list` only when `capabilities` names them, and a list that errors marks it truncated. Leave out `resources` and `prompts` if you have none, rather than advertising them and answering `Method not found`.
- **Return HTTP 400 only for the 2026-07-28 errors** (header and body version mismatch, unsupported version). A request with no `_meta` version is from an older client: answer it.
- **Keep the handshake cheap.** Every connected Claude session runs the handshake, so on the Cloudflare free plan it is most of the 100,000 daily requests (see `worker-request-budget` in [guards.md](guards.md)). Cache-hint the lists (`ttlMs`) on 2026-07-28 and keep them out of rate limits meant for tool calls.
- **Do not block datacenter or bot user agents on `/mcp`.** Scanners and Claude itself call from cloud IPs. A WAF challenge there reads as `blocked`.

## Checklist for a new connector

- [ ] The directory's own client (pinned version, `auto` negotiation) connects and lists every tool.
- [ ] Every tool has a title, a description of at least 20 characters and annotations (`readOnlyHint`, `openWorldHint`).
- [ ] `capabilities` names only lists the server answers.
- [ ] `/mcp` answers POST and gives 405 to GET, with no WAF challenge in front.
- [ ] The listing has a description of at least 140 characters, a category and an https image logo.
- [ ] If a directory shows "Not Checked", wait for its scan, or ask the directory to scan it. Do not change the server.

## How GEL keeps MCP servers healthy

The rules above are the [`mcp-server` guard](guards.md). In a repo with an MCP server:

1. Declare the endpoint in `docs/gel.json`: `"mcp_server": {"url": "https://host/mcp"}`.
2. Commit a probe: `gel mcp-probe --url https://host/mcp --write docs/bench/mcp-probe.json`. It takes the steps a directory scanner takes and never calls a tool.
3. Each night the GEL autofix (`gel/fix-mcp-server`) probes again when the probe is a week old, takes out lists nothing answers, and has a model write missing tool titles, short descriptions and annotations. The PR merges itself once its checks are green, but only when step 1 and 2 are done and the probe got through `initialize`: otherwise GEL could not tell a broken fix from today's answer, so a person merges it.
4. Each hour after a fix merges, `scripts/mcp-verify.mjs` waits for the deploy and probes the live server. If a step that passed now fails, it reverts the fix, merges the revert and files an issue, and GEL leaves that repo alone until a person closes the issue.
5. Every 3 hours `.github/workflows/nightly-coverage.yml` checks that the last nightly reached each of these repos (`scripts/nightly-coverage.mjs`). One it missed, because the job timed out, crashed or never started, is run again on its own, and an issue stays open until it is reached.

A server whose `/mcp` needs a key: give it a probe key that answers the handshake and `tools/list` and refuses `tools/call`, so a leak shows only the public tool list. flisk-sh/secrets makes the key (`mcpProbeKeys` in its `targets.json`), puts it on the Worker, and writes `GEL_MCP_KEYS` (a JSON map of URL to key) in flisk-sh/gel. `gel mcp-probe` sends the key for its URL from that variable, and the result records `"auth": "key"` but never the key.

Kill switch for all of it: the repository variable `GEL_PAUSE` set to `1` in flisk-sh/gel.

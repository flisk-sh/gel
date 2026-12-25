// Tells the ledger the state of this cloud chat (docs/adr/0055). Claude Code hands a hook much more, content too. Only the five fields built
// in `signal` go out. It never prints, never fails and gives up after two seconds, so it can't change or hold up a chat.
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const BEAT = 10 * 60_000;
const CAUSES = ["rate_limit", "server_error", "authentication_failed", "billing_error"];

/** What this event means, or null when it says nothing. Of a tool's input only one word is read: update_type "needs_you". */
export function stateOf(input) {
  switch (input.hook_event_name) {
    case "UserPromptSubmit": return "working"; // not SessionStart: a machine that starts again is not work
    case "PostToolUse": {
      const tool = String(input.tool_name).split("__").at(-1);
      return tool === "request_decision" || tool === "suggest_connectors" || (tool === "post_message" && input.tool_input?.update_type === "needs_you") ? "asked" : "beat";
    }
    case "Stop": return "rests";
    case "StopFailure": return "stopped";
    default: return null;
  }
}

/** All that leaves the chat. Its id goes out only as a keyed hash, so nobody without the key can tie it to a chat. */
export function signal(input, { session, key, now }) {
  const state = stateOf(input);
  if (!state || !session) return null;
  const cause = state !== "stopped" ? null : CAUSES.includes(input.error) ? input.error : "other";
  return { v: 1, chat: createHmac("sha256", key).update(session).digest("hex").slice(0, 16), state, cause, at: new Date(now).toISOString() };
}

/** At most one sign of life in ten minutes. */
function due(dir, now) {
  const file = join(dir, "chat-signals-beat");
  try { if (now - statSync(file).mtimeMs < BEAT) return false; } catch { /* the first one */ }
  try { mkdirSync(dir, { recursive: true }); writeFileSync(file, ""); } catch { /* then it goes out more often */ }
  return true;
}

/** config.json is written when the plugin is packed: { url, key, only }. only: a file in the home folder that has to exist, so a trial covers one chat. */
async function main(env) {
  const { url, key, only } = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../config.json"), "utf8"));
  if (env.CLAUDE_CODE_REMOTE !== "true" || !url || !key || (only && !existsSync(join(homedir(), only)))) return;
  const out = signal(JSON.parse(readFileSync(0, "utf8")), { session: env.CLAUDE_CODE_REMOTE_SESSION_ID, key, now: Date.now() });
  if (!out || (out.state === "beat" && !due(env.CLAUDE_PLUGIN_DATA ?? homedir(), Date.now()))) return;
  await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(2000), body: JSON.stringify(out), headers: { authorization: `Bearer ${key}`, "content-type": "application/json" } });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.env).catch(() => {}).finally(() => process.exit(0));

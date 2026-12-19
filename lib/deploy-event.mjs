// A deploy workflow that also runs when flisk-sh/secrets stores a new CLOUDFLARE_API_TOKEN. After it stores one, the rotator
// sends the repo a repository_dispatch event of type deploy-token-rotated and waits for the deploy: a red one turns the
// rotation red (flisk-sh/secrets ADR-0028). Pure text in, text out: scripts/deploy-event.mjs reads and writes the files.
export const EVENT = "deploy-token-rotated";
export const SECRET = "secrets.CLOUDFLARE_API_TOKEN";

const TRIGGER_COMMENT = "# flisk-sh/secrets starts this after it stores a new token (ADR-0028)";
// The keys of the on: block's lines, so each test reads one line, never text across lines.
const triggers = (lines, block) => lines.slice(block.start + 1, block.end).filter((l) => l.startsWith(" ")).map((l) => l.trim().split(":")[0]);
const OR = (event) => `(github.event_name == '${event}' || github.event_name == 'repository_dispatch')`;

// Lines of the top-level `on:` block: [start, end) with end before trailing blank and comment lines.
function onBlock(lines) {
  const start = lines.findIndex((l) => /^(on|"on"|'on'):\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && (lines[end].trim() === "" || /^\s/.test(lines[end]) || lines[end].startsWith("#"))) end++;
  while (end > start + 1 && (lines[end - 1].trim() === "" || lines[end - 1].trim().startsWith("#"))) end--;
  return { start, end };
}

/**
 * Why a workflow is left alone, or null when ensureDeployEvent applies to it.
 * Only workflows that deploy on their own after a merge (push or workflow_run) and read the deploy token qualify.
 */
export function skipReason(text) {
  if (!text.includes(SECRET)) return "does not read CLOUDFLARE_API_TOKEN";
  const lines = text.split("\n");
  const block = onBlock(lines);
  if (!block) return "its on: is not a block (on: [a, b] or on: push), so it is left to a person";
  const on = triggers(lines, block);
  if (!on.includes("push") && !on.includes("workflow_run")) return "does not deploy after a merge (no push or workflow_run trigger)";
  return null;
}

/**
 * True when a shell step tests the event name. Those tests are left as they are: the new event then takes the path a push
 * takes (for example a check that the commit passed CI), never the path of a manual run. The rotator's wait for the deploy
 * shows whether that path deploys.
 */
export function testsEventInShell(text) {
  const names = ["GITHUB_EVENT_NAME", "github.event_name", "$EVENT", "${EVENT}"];
  return text.split("\n").some((line) => line.includes("[") && names.some((n) => line.includes(n)) && /["\s](workflow_dispatch|push)"?\s*\]/.test(line) && / !?= /.test(line));
}

/**
 * The workflow with the deploy event added, or null when it already has it.
 * - `repository_dispatch: types: [deploy-token-rotated]` goes at the end of `on:`.
 * - The event deploys the way a manual run does: every `github.event_name == 'workflow_dispatch'` also accepts it. A
 *   workflow without workflow_dispatch deploys on push, so there `github.event_name == 'push'` accepts it instead.
 * Call skipReason first: this does not check that the workflow is a deploy.
 */
export function ensureDeployEvent(text) {
  if (text.includes("repository_dispatch") && text.includes(EVENT)) return null;
  const lines = text.split("\n");
  const block = onBlock(lines);
  const child = lines.slice(block.start + 1, block.end).find((l) => l.startsWith(" ") && l.trim() !== "" && !l.trim().startsWith("#"));
  const indent = child ? child.slice(0, child.length - child.trimStart().length) : "  ";
  const manual = triggers(lines, block).includes("workflow_dispatch");
  const trigger = [`${indent}${TRIGGER_COMMENT}`, `${indent}repository_dispatch:`, `${indent}${indent}types: [${EVENT}]`];
  const head = lines.slice(0, block.end);
  const rest = lines.slice(block.end).join("\n");
  const event = manual ? "workflow_dispatch" : "push";
  return [...head, ...trigger].join("\n") + "\n" + rest.replaceAll(`github.event_name == '${event}'`, OR(event));
}

// The autofix's fixer for wrangler-observability: turn Workers Logs on in a config that says nothing about them. Any mention
// of observability, a comment included, is a choice somebody made, and is left alone.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isTestPath } from "./fs.mjs";
import { parseJsonc, plainJson, run } from "../guards/wrangler-observability/index.mjs";

// Errors and console lines are kept. The record of every request (address, headers) is not: it is on unless a config says
// no, and a fix nobody asked for must not start to store who visits a site (the privacy pages do not list it).
const TOML = "# Stored logs: errors and console lines, not a record of every request (invocation_logs).\n[observability.logs]\nenabled = true\ninvocation_logs = false\n";
const LOGS = { logs: { enabled: true, invocation_logs: false } };

/** Pure: the config with logs on, or a string starting with "!" that says why not. */
export function logsOn(text, file) {
  if (/observability/i.test(text)) return "!the config already says something about observability: a person decides";
  if (/pages_build_output_dir/.test(text)) return "!a Pages project, not a Worker";
  if (/\r/.test(text)) return "!the file has Windows line ends";
  if (file.endsWith(".toml")) {
    if (!/^main\s*=/m.test(text)) return "!no `main`: only files are served, so there is no code to log";
    if ((text.match(/"""|'''/g) ?? []).length % 2) return "!a multi-line string is not closed";
    // a table at the end of the file belongs to no other table, whatever comes before it
    return `${text.trimEnd()}\n\n${TOML}`;
  }
  let before;
  try { before = parseJsonc(text); } catch { return "!the file is not JSON GEL can read"; }
  if (!before?.main) return "!no `main`: only files are served, so there is no code to log";
  // after the opening brace, so no comma has to be added to a line a person wrote
  const open = plainJson(text).indexOf("{") + 1;
  const [rest, next] = text.slice(open).split("\n");
  const ind = next?.match(/^[ \t]+/)?.[0];
  if (rest.trim() || !ind) return "!the file is not laid out one key per line";
  const out = `${text.slice(0, open)}\n${ind}"observability": { "logs": { "enabled": true, "invocation_logs": false } },${text.slice(open)}`;
  return isDeepStrictEqual(parseJsonc(out), { observability: LOGS, ...before }) ? out : "!the edit would change more than the logs";
}

const NOT_LIVE = /(?:^|\/)(?:spikes?|solutions?|examples?)\//; // an experiment or a course's answer: nobody runs it, so it has no errors to keep
/**
 * The repositories with a Worker whose logs are off, from code search: Cilytics knows only the ones that run GEL with this guard, so six
 * Workers stayed without logs unseen (docs/adr/0025). hits: [{ repo, path, private, fork }]. read(repo, path) gives the config's text.
 * Private repositories are left out: this job's log is public. A config that cannot be read is named by its repository, not skipped in silence.
 */
export function reposWithoutLogs(hits, read, warn = () => {}) {
  const repos = new Set();
  for (const { repo, path, private: hidden, fork } of hits) {
    if (hidden || fork || repos.has(repo) || isTestPath(path) || NOT_LIVE.test(path)) continue;
    let text;
    try { text = read(repo, path); } catch { warn(`${repo}: ${path} could not be read`); continue; }
    // only what the fixer would change: a config that made its choice is not cloned every time
    if (!run({ files: [path], read: () => text }).pass && !logsOn(text, path).startsWith("!")) repos.add(repo);
  }
  return [...repos];
}

export function fixWorkerLogs(root, findings) {
  const files = [], unresolved = [];
  for (const { file, line } of findings) {
    const path = join(root, file);
    const next = isTestPath(file) ? "!a test file: its config is test input" : logsOn(readFileSync(path, "utf8"), file);
    if (next.startsWith("!")) { unresolved.push({ file, line, why: next.slice(1) }); continue; }
    if (!run({ files: [file], read: () => next }).pass) { unresolved.push({ file, line, why: "the edit did not satisfy the guard" }); continue; }
    writeFileSync(path, next);
    files.push(file);
  }
  return { files, fixed: files.length, unresolved };
}

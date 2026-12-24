// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
// A Playwright suite that no workflow runs on a pull request: the tests look like protection and protect nothing
// (flisk-sh/learn had 18 of them; a broken page passed every check). See docs/adr/0049.
// A suite is a playwright.config.* file. It counts as run when a workflow with a pull_request (or merge_group) trigger calls
// `playwright test`, or a package.json script that does, by name, also through another script.
import { parseYaml } from "../../lib/yaml-lite.mjs";

export const name = "browser-tests-run";

const CONFIG = /(?:^|\/)playwright\.config\.(?:js|cjs|mjs|ts|cts|mts)$/;
const SKIP = /(?:^|\/)(?:node_modules|fixtures|templates?|examples?|vendor)\//;
const CALL = /\bplaywright(?:@[\w.^~-]+)?\s+test\b/;

const jsonOf = (text) => { try { return JSON.parse(text); } catch { return null; } };
const runsScript = (text, script) => new RegExp(String.raw`\b(?:npm|pnpm|yarn|bun)\b[^\n;&|]*?\s${script.replace(/[.*+?^$()|[\]\\{}]/g, String.raw`\$&`)}(?![\w:.-])`).test(text);

/** The names of the scripts that end in `playwright test`, directly or through another script. */
export function browserScripts(files, read) {
  const scripts = files.filter((f) => /(?:^|\/)package\.json$/.test(f) && !SKIP.test(f)).flatMap((f) => Object.entries(jsonOf(read(f) ?? "")?.scripts ?? {}));
  const found = new Set(scripts.filter(([, cmd]) => CALL.test(cmd)).map(([n]) => n));
  for (let grew = true; grew;) {
    grew = false;
    for (const [n, cmd] of scripts) if (!found.has(n) && [...found].some((s) => runsScript(String(cmd), s))) { found.add(n); grew = true; }
  }
  return [...found];
}

const onPullRequest = (doc) => {
  const on = doc?.on ?? doc?.true; // YAML 1.1 reads a bare `on` as true
  const names = typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {});
  return names.some((n) => ["pull_request", "pull_request_target", "merge_group", "workflow_call"].includes(n));
};

export function run({ files, read }) {
  const configs = files.filter((f) => CONFIG.test(f) && !SKIP.test(f));
  if (!configs.length) return { pass: true, findings: [] };
  const scripts = browserScripts(files, read);
  for (const f of files.filter((x) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(x))) {
    const text = read(f) ?? "";
    let doc;
    try { doc = parseYaml(text); } catch { return { pass: true, findings: [] }; } // unreadable: skip rather than guess
    if (!onPullRequest(doc)) continue;
    const commands = Object.values(doc?.jobs ?? {}).flatMap((j) => (Array.isArray(j?.steps) ? j.steps : [])).map((s) => String(s?.run ?? "")).join("\n");
    if (CALL.test(commands) || scripts.some((s) => runsScript(commands, s))) return { pass: true, findings: [] };
  }
  return { pass: false, findings: configs.map((file) => ({ file, line: 1, message: `no workflow runs these browser tests on a pull request${scripts.length ? ` (the script is "${scripts[0]}")` : ""}, so a broken page passes every check` })) };
}

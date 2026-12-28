#!/usr/bin/env node
// Checks that the default branches of the flisk-sh repositories in WATCH still require their checks (lib/ruleset-watch.mjs).
// Missing ones are put back when ADMIN_TOKEN can, and an issue in flisk-sh/gel says what happened. Dry run unless --apply.
// Reads with GH_TOKEN, writes rulesets with ADMIN_TOKEN, writes the issue with ISSUES_TOKEN (the workflow's own token).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { WATCH, watchOne, culprit, pickRuleset } from "../lib/ruleset-watch.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

const apply = process.argv.includes("--apply");
const org = "flisk-sh";
const home = process.env.GITHUB_REPOSITORY || `${org}/gel`;
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found (set GH_BIN)"); process.exit(1); }
if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const run = (token, args, input) => execFileSync(GH, args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26, env: { ...process.env, ...(token ? { GH_TOKEN: token } : {}) } });
const api = (token, ...a) => JSON.parse(run(token, ["api", ...a]) || "null");
const issues = (args) => run(process.env.ISSUES_TOKEN || process.env.GH_TOKEN, args);

for (const { repo, checks, pins, bypass } of WATCH) {
  const full = `${org}/${repo}`;
  try {
    const admin = process.env.ADMIN_TOKEN;
    const result = watchOne({
      repo, checks, pins, bypass, apply,
      read: () => api(process.env.GH_TOKEN, `repos/${full}/rules/branches/${api(process.env.GH_TOKEN, `repos/${full}`).default_branch}`),
      rulesets: admin ? () => api(admin, `repos/${full}/rulesets`).map((r) => api(admin, `repos/${full}/rulesets/${r.id}`)) : null,
      who: admin ? () => { const t = pickRuleset(api(admin, `repos/${full}/rulesets`).map((r) => api(admin, `repos/${full}/rulesets/${r.id}`))); return t ? culprit(api(admin, `repos/${full}/rulesets/${t.id}/history?per_page=30`), checks, (v) => api(admin, `repos/${full}/rulesets/${t.id}/history/${v}`)) : ""; } : null,
      put: (id, body) => run(admin, ["api", "-X", "PUT", `repos/${full}/rulesets/${id}`, "--input", "-"], JSON.stringify(body)),
      create: (body) => run(admin, ["api", "-X", "POST", `repos/${full}/rulesets`, "--input", "-"], JSON.stringify(body)),
      raise: (t, b) => { if (apply) console.log(`issue ${raise(issues, home, t, b)}`); else console.log(`(dry run) issue: ${t}`); },
      close: (t, why) => { if (apply && resolve(issues, home, t, why)) console.log(`closed the issue for ${repo}`); },
    });
    console.log(`${result.padEnd(8)} ${full}`);
  } catch (e) {
    console.log(`fail     ${full} ${String(e.stderr ?? e.message).split("\n")[0]}`);
  }
}

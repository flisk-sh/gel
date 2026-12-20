#!/usr/bin/env node
// Puts gel's required checks back when the ruleset was weakened (lib/keep-ruleset.mjs). Dry run unless --apply.
// GH_TOKEN needs Administration on the repository; ISSUES_TOKEN writes the alarm when the ruleset cannot be restored.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { keep } from "../lib/keep-ruleset.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

// A fixed path, so nothing put earlier in PATH can stand in for it and read the token.
const GH = process.env.GH_PATH ?? ["/usr/bin/gh", "/opt/homebrew/bin/gh", "/usr/local/bin/gh"].find((p) => existsSync(p));
const run = (args, opt = {}) => execFileSync(GH, args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...opt });
const repo = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const apply = process.argv.includes("--apply");
const want = JSON.parse(readFileSync(new URL("../.github/rulesets/gel-required.json", import.meta.url), "utf8"));
const issues = (a) => run(a, { env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
const say = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`); };
const TITLE = `GEL cannot restore the required checks in ${repo}`;

try {
  const found = keep({
    repo, want, apply,
    read: (path) => JSON.parse(run(["api", path])),
    write: (method, path, body) => run(["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body) }),
  });
  say(found.length ? `${apply ? "restored" : "weaker (dry run)"}: ${found.join(", ")}` : "the ruleset holds");
  if (apply) resolve(issues, repo, TITLE, "The ruleset holds again.");
} catch (e) {
  const why = String(e.stderr || e.message).trim().split("\n")[0];
  say(`failed: ${why}`);
  if (apply) raise(issues, repo, TITLE, `\`scripts/keep-ruleset.mjs\` could not put back \`.github/rulesets/gel-required.json\`: ${why}`);
  // A token without Administration cannot be fixed by retrying: the alarm issue says so, and the run stays green so it does
  // not turn every pull request's checks red. Anything else is a real failure.
  if (/HTTP 403|HTTP 404/.test(why)) process.exit(0);
  process.exit(1);
}

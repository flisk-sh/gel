// The reusable workflow that merges green Dependabot pull requests: its script runs here against a stand-in for gh.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = readFileSync(new URL("../.github/workflows/dependabot-merge.yml", import.meta.url), "utf8")
  .split("        run: |\n")[1].replace(/^ {10}/gm, "");

const FAKE_GH = `#!/usr/bin/env bash
data=$(dirname "$0")/data.json
if [ "$1" = pr ]; then echo "$3" >> "$(dirname "$0")/merged"; exit 0; fi
jq -r --arg p "\${2%%\\?*}" '.[$p]' "$data" | jq -r "$4"
`;

const pull = (number, ref = "dependabot/npm_and_yarn/x") => ({
  number, draft: false, user: { login: "dependabot[bot]" },
  head: { sha: `sha${number}`, ref, repo: { full_name: "o/r" } }, base: { ref: "main", repo: { default_branch: "main" } },
});
const info = (...types) => ["bump x", "", "---", "updated-dependencies:", ...types.flatMap((t) => ["- dependency-name: x", ...(t ? [`  update-type: version-update:semver-${t}`] : [])]), "..."].join("\n");

function merged(cases, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "dm-"));
  const data = { "repos/o/r/pulls": cases.map((c) => pull(c.n, c.ref)) };
  for (const c of cases) {
    data[`repos/o/r/pulls/${c.n}/commits`] = (c.authors ?? ["dependabot[bot]"]).map((login) => ({ author: { login } }));
    data[`repos/o/r/commits/sha${c.n}`] = { commit: { message: info(...(c.types ?? ["patch"])) } };
    const runs = (c.checks ?? ["success"]).map((conclusion) => ({ conclusion }));
    data[`repos/o/r/commits/sha${c.n}/check-runs`] = { total_count: runs.length, check_runs: runs };
  }
  writeFileSync(join(dir, "data.json"), JSON.stringify(data));
  writeFileSync(join(dir, "gh"), FAKE_GH);
  chmodSync(join(dir, "gh"), 0o755);
  writeFileSync(join(dir, "merged"), "");
  execFileSync("bash", ["-eo", "pipefail", "-c", script], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, REPO: "o/r", DRY_RUN: "false", ...env } });
  return readFileSync(join(dir, "merged"), "utf8").split("\n").filter(Boolean).map(Number);
}

test("merges only green patch and minor updates that Dependabot alone wrote", () => {
  assert.deepEqual(merged([
    { n: 1 },
    { n: 2, types: ["minor", "patch"], checks: ["success", "skipped"] },
    { n: 3, types: ["major"] },
    { n: 4, types: ["patch", null] },
    { n: 5, checks: ["success", "failure"] },
    { n: 6, checks: ["skipped"] },
    { n: 7, checks: ["success", null] },
    { n: 8, authors: ["dependabot[bot]", "someone"] },
    { n: 9, ref: "dependabot/github_actions/x" },
  ]), [1, 2]);
});

test("a dry run merges nothing", () => {
  assert.deepEqual(merged([{ n: 1 }], { DRY_RUN: "true" }), []);
});

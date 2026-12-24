// scripts/batch.mjs --only-producer on a repo whose open gel/batch PR carries another producer's change. A run limited to
// icons closed flisk-sh/ship#109, which carried a pin the repo still needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TITLE as TRIM } from "../lib/batch/ci-trim.mjs";
import { TITLE as EVENT } from "../lib/batch/deploy-event.mjs";
import { TITLE as PRINCIPLES } from "../lib/batch/principles.mjs";

const script = fileURLToPath(new URL("../scripts/batch.mjs", import.meta.url));
const PR = "https://github.com/o/app/pull/1";
const content = (s) => ({ content: Buffer.from(s).toString("base64") });
const TEST_YML = "name: test\non:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node --test\n";
const DEPLOY_YML = "name: deploy\non:\n  push:\n    branches: [main]\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx wrangler deploy\n        env:\n          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}\n";

/** Runs the job against a gh that answers from `workflows` (name -> text on main); the open PR holds one commit, `headline`. */
function run(only, headline, workflows) {
  const dir = mkdtempSync(join(tmpdir(), "batch-limited-"));
  try {
    const gh = join(dir, "gh"), log = join(dir, "log");
    const answers = [
      ["^api user$", { login: "bot", id: 1 }],
      ["^repo list", [{ name: "app", defaultBranchRef: { name: "main" }, isFork: false, isPrivate: false }]],
      ["^pr list", [{ url: PR }]],
      ["^pr view .* body$", { body: "" }],
      ["^pr view", { reviewDecision: "", reviews: [], latestReviews: [] }],
      ["^pr ", ""],
      ["pulls/1/commits", [{ sha: "c1", author: { login: "bot" }, commit: { message: headline, author: { name: "bot" } } }]],
      ["commits/c1/check-runs", { check_runs: [] }],
      ["contents/.github/workflows\\?ref=main$", Object.keys(workflows).map((name) => ({ type: "file", name, path: `.github/workflows/${name}` }))],
      ...Object.entries(workflows).map(([name, text]) => [`contents/.github/workflows/${name}\\?ref=main$`, content(text)]),
      ["rules/branches/main$", []],
      ["compare/main...gel/batch$", { files: [{ filename: "stale" }] }],
      ["git/ref/heads/main$", { object: { sha: "h" } }],
      ["git/commits/h$", { tree: { sha: "t" } }],
      ["^api -X (POST|PATCH) repos/o/app/git/", { sha: "new" }],
    ];
    writeFileSync(log, "");
    writeFileSync(gh, `#!${process.execPath}
const fs = require("node:fs");
const line = process.argv.slice(2).join(" ");
const input = process.argv.includes("--input") ? fs.readFileSync(0, "utf8") : "";
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify([line, input]) + "\\n");
const hit = ${JSON.stringify(answers)}.find(([re]) => new RegExp(re).test(line));
if (!hit) { process.stderr.write("HTTP 404: Not Found\\n"); process.exit(1); }
process.stdout.write(typeof hit[1] === "string" ? hit[1] : JSON.stringify(hit[1]));
`);
    chmodSync(gh, 0o755);
    const out = execFileSync(process.execPath, [script, "--org", "o", "--apply", "--only-producer", only], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "", GEL_BATCH_SKIP: "", ISSUES_TOKEN: "" } });
    const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    return { out, calls, commits: calls.filter(([a]) => a.includes("git/commits --input")).map(([, body]) => JSON.parse(body).message.split("\n")[0]) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const closed = (calls) => calls.some(([a]) => a.startsWith("pr close"));

test("a limited run with nothing of its own keeps the pull request that carries another producer's change", () => {
  const { out, calls, commits } = run("deploy-event", TRIM, { "test.yml": TEST_YML });
  assert.ok(!closed(calls), out);
  assert.deepEqual(commits, [TRIM], out);
});

test("a limited run with a change of its own adds it next to the one the branch carries", () => {
  const { out, calls, commits } = run("deploy-event", TRIM, { "test.yml": TEST_YML, "deploy.yml": DEPLOY_YML });
  assert.ok(!closed(calls), out);
  assert.deepEqual(commits, [TRIM, EVENT], out);
});

test("a pull request is left as it is while a producer it carries cannot be set up", () => {
  // principles reads its documents in setup, and this gh has none
  const { out, calls, commits } = run("ci-trim", PRINCIPLES, { "test.yml": TEST_YML });
  assert.match(out, /^stop {2}principles/m);
  assert.match(out, /^hold .*pull\/1 carries principles/m);
  assert.ok(!closed(calls), out);
  assert.deepEqual(commits, []);
});

test("a pull request whose change reached the default branch is still closed", () => {
  const { out, calls } = run("deploy-event", TRIM, {});
  assert.ok(closed(calls), out);
});

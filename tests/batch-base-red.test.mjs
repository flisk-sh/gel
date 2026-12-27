// scripts/batch.mjs on an open gel/batch PR that is red only because the default branch was. flisk.si#235 was tested while
// flisk.si's main was broken. Its files did not change after the repair, so every later run left it red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TITLE as TRIM, trim } from "../lib/batch/ci-trim.mjs";
import { baseRepaired, withStoppedLegs } from "../lib/inherited-red.mjs";
import { readMarks, writeMarks } from "../lib/batch/plan.mjs";

const script = fileURLToPath(new URL("../scripts/batch.mjs", import.meta.url));
const content = (s) => ({ content: Buffer.from(s).toString("base64") });
const FILE = ".github/workflows/test.yml";
const TEST_YML = "name: test\non:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node --test\n";
const check = (conclusion, name = "check") => ({ name, status: conclusion ? "completed" : "in_progress", conclusion });

/** One run on a PR that holds exactly what would be planned. `pr`, `old` and `today` are the check runs of its head, of the commit it was built on and of main now. */
function run({ pr, old, today, moved = true, body = "" }) {
  const dir = mkdtempSync(join(tmpdir(), "batch-base-red-"));
  try {
    const gh = join(dir, "gh"), log = join(dir, "log");
    const runs = (list) => ({ total_count: list.length, check_runs: list });
    const branch = trim(new Map([[FILE, TEST_YML]]), []).files.find((f) => f.path === FILE).content;
    const main = moved ? "new" : "old";
    const answers = [
      ["^api user$", { login: "bot", id: 1 }],
      ["^repo list", [{ name: "app", defaultBranchRef: { name: "main" }, isFork: false, isPrivate: false }]],
      ["^pr list", [{ url: "https://github.com/o/app/pull/1" }]],
      ["^pr view .* body$", { body }],
      ["^pr view", { reviewDecision: "", reviews: [], latestReviews: [] }],
      ["^pr ", ""],
      ["pulls/1/commits", [{ sha: "c1", parents: [{ sha: "old" }], author: { login: "bot" }, commit: { message: TRIM, author: { name: "bot" } } }]],
      ["commits/c1/check-runs", runs(pr)],
      ["commits/new/check-runs", runs(today)],
      ["commits/old/check-runs", runs(old)],
      ["contents/.github/workflows\\?ref=main$", [{ type: "file", name: "test.yml", path: FILE }]],
      [`contents/${FILE}\\?ref=main$`, content(TEST_YML)],
      [`contents/${FILE}\\?ref=gel`, content(branch)],
      ["rules/branches/main$", []],
      ["compare/main...gel/batch$", { files: [{ filename: FILE }] }],
      ["git/ref/heads/main$", { object: { sha: main } }],
      ["git/commits/(old|new)$", { tree: { sha: "t" } }],
      ["^api -X (POST|PATCH) repos/o/app/git/", { sha: "made" }],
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
    const out = execFileSync(process.execPath, [script, "--org", "o", "--apply", "--only-producer", "ci-trim"], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "", GEL_BATCH_SKIP: "", ISSUES_TOKEN: "" } });
    const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const parents = calls.filter(([a]) => a.includes("git/commits --input")).map(([, b]) => JSON.parse(b).parents[0]);
    const edited = calls.find(([a]) => a.startsWith("pr edit"))?.[0];
    return { out, parents, marks: edited && readMarks(edited), left: calls.some(([a]) => a.startsWith("pr comment")) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("a PR that took its red over from main is built again on the repaired main, and no producer gets a mark", () => {
  const { out, parents, marks } = run({ pr: [check("failure")], old: [check("failure")], today: [check("success")] });
  assert.deepEqual(parents, ["new"], out);
  assert.match(out, /is red only because main was \(check\), and main is green again: rebuilt/);
  assert.deepEqual(marks, { red: {}, out: [] });
});

test("a mark an earlier run gave for that red is taken back, so the next red is the first", () => {
  const body = writeMarks({ red: { c1: ["ci-trim"], c0: ["ci-trim"] }, out: [] });
  const { out, marks, left } = run({ pr: [check("failure")], old: [check("failure")], today: [check("success")], body });
  assert.deepEqual(marks, { red: { c0: ["ci-trim"] }, out: [] }, out);
  assert.equal(left, false);
});

for (const [why, state] of [
  ["main is still red", { today: [check("failure")] }],
  ["main's check still runs", { today: [check(null)] }],
  ["main has not moved", { today: [check("success")], moved: false }],
]) test(`it stays as it is while ${why}`, () => {
  const { out, parents } = run({ pr: [check("failure")], old: [check("failure")], ...state });
  assert.deepEqual(parents, [], out);
  assert.match(out, /^have /m);
});

test("a red of its own is counted as before and starts no rebuild", () => {
  for (const old of [[check("success")], [check("failure")]]) {
    const pr = [check("failure"), check("failure", "lint")];
    const { out, parents, marks } = run({ pr, old, today: [check("success")] });
    assert.deepEqual(parents, [], out);
    assert.deepEqual(marks.red, { c1: ["ci-trim"] });
  }
});

test("a check that is missing on main today is not a repaired one", () => {
  assert.equal(baseRepaired(["check"], []), false);
  assert.equal(baseRepaired(null, [check("success")]), false);
  assert.equal(baseRepaired(["check", "lint"], [check("success"), check("success", "lint")]), true);
});

// hackathon-starter#11: Node 24 failed first on the PR and Node 26 first on main, and GitHub stopped the other legs each time
test("another leg of the same matrix failed first on main: still main's red, and rebuilt", () => {
  const legs = (a, b) => [check(a, "build (24.x, ubuntu)"), check(b, "build (26.x, ubuntu)")];
  const { out, parents, marks } = run({ pr: legs("failure", "cancelled"), old: legs("cancelled", "failure"), today: legs("success", "success") });
  assert.deepEqual(parents, ["new"], out);
  assert.deepEqual(marks, { red: {}, out: [] });
});

test("a stopped leg counts only when its own matrix broke", () => {
  const runs = [check("cancelled", "build (24.x)"), check("cancelled", "e2e (24.x)"), check("cancelled", "lint"), check("success", "build (22.x)")];
  assert.deepEqual(withStoppedLegs(["build (26.x)"], runs), ["build (26.x)", "build (24.x)"]);
  assert.deepEqual(withStoppedLegs(["lint"], runs), ["lint"]);
});

// On 2026-12-23 fourteen cloud tasks were gone and nobody knew since when (docs/adr/0040).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TASKS, issueTitle, lastRunOf, stopped, watchTasks } from "../lib/cloud-tasks.mjs";
import { sections } from "../lib/needs-you.mjs";

const now = Date.parse("2026-12-24T12:00:00Z");
const ago = (h) => new Date(now - h * 3_600_000).toISOString();
const task = { name: "x", title: "Flisk: x", every: 6 };

test("one missed run is fine, two in a row or silence is not", () => {
  assert.equal(stopped(task, ago(12.5), now), null);
  assert.match(stopped(task, ago(14), now), /Its last run was 2026-12-23 22:00 UTC[\s\S]*usage limit/);
  assert.match(stopped(task, null, now), /never reported a run/);
});

test("its issue also shows in the morning list", () => {
  const issue = { repo: "o/gel", number: 1, title: issueTitle(task), url: "https://github.com/o/gel/issues/1", createdAt: ago(1), labels: [] };
  assert.equal(sections({ prs: [], issues: [issue], home: "o/gel" }).alarms.length, 1);
});

test("AGENTS.md says what each task does, so it can be created again", () => {
  const agents = readFileSync(new URL("../AGENTS.md", import.meta.url), "utf8");
  for (const t of TASKS) assert.ok(agents.includes(`"${t.title}"`), t.title);
});

test("a stopped task opens its issue, a running one closes it, and a dry run writes nothing", () => {
  const calls = [];
  const open = [{ number: 7, title: issueTitle({ name: "b" }), url: "u" }];
  const gh = (args) => { assert.ok(Array.isArray(args), "gh takes its arguments as one list"); calls.push(args.slice(0, 3).join(" ")); return args[1] === "list" ? JSON.stringify(open) : args[0] === "api" ? JSON.stringify(open) : "u"; };
  const tasks = [{ ...task, name: "a" }, { ...task, name: "b" }];
  const lastRun = (n) => (n === "a" ? null : ago(1));
  assert.deepEqual(watchTasks({ lastRun, home: "o/gel", gh: null, tasks, now }).map((l) => l.split(",")[0]), ["cloud task a: stopped", "cloud task b: runs"]);
  assert.equal(calls.length, 0);
  watchTasks({ lastRun, home: "o/gel", gh, tasks, now });
  assert.ok(calls.some((c) => c.startsWith("issue create")), calls.join("; "));
  assert.ok(calls.includes("issue close 7"), calls.join("; "));
});

test("no file is never reported, and an error of GitHub is not a stop", () => {
  const notFound = (e) => e.message === "404", home = "o/gel";
  assert.equal(lastRunOf("a", { home, notFound, api: (path) => { assert.equal(path, "repos/o/gel/commits?sha=cloud-tasks&path=a&per_page=1"); return [{ commit: { committer: { date: ago(1) } } }]; } }), ago(1));
  assert.equal(lastRunOf("a", { home, notFound, api: () => [] }), null);
  assert.equal(lastRunOf("a", { home, notFound, api: () => { throw new Error("404"); } }), null);
  assert.throws(() => lastRunOf("a", { home, notFound, api: () => { throw new Error("502"); } }), /502/);
});

test("the schedule watchdog looks at the tasks also when a step before it failed", () => {
  const yml = readFileSync(new URL("../.github/workflows/schedule-watchdog.yml", import.meta.url), "utf8");
  assert.match(yml.split("  merge-job:")[1], /issues: write[\s\S]*cloud task missed its runs\n {8}if: always\(\)[\s\S]*node scripts\/cloud-tasks\.mjs \$APPLY/);
});

test("it writes with the workflow's own token, which may not ask who is signed in (main, Dec 26)", () => {
  const dir = mkdtempSync(join(tmpdir(), "cloud-tasks-"));
  try {
    const bin = join(dir, "gh");
    writeFileSync(bin, `#!${process.execPath}
const a = process.argv.slice(2);
if (a[0] === "api" && a[1] === "user") { console.error("gh: Resource not accessible by integration (HTTP 403)"); process.exit(1); }
if (a[0] === "api" && a[1].includes("sha=cloud-tasks")) console.log(JSON.stringify([{ commit: { committer: { date: new Date().toISOString() } } }]));
else console.log("[]");
`);
    chmodSync(bin, 0o755);
    const script = fileURLToPath(new URL("../scripts/cloud-tasks.mjs", import.meta.url));
    const out = execFileSync(process.execPath, [script, "--apply"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { GH_BIN: bin, PATH: process.env.PATH } });
    assert.equal(out.trim().split("\n").length, TASKS.length);
    assert.match(out, /cloud task fix-red-main: runs/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the two fixers run twice a day: 24 hours of silence is fine, 26 is not (ADR 0139)", () => {
  for (const name of ["unstick-prs", "fix-red-main"]) {
    const t = TASKS.find((x) => x.name === name);
    assert.equal(stopped(t, ago(24.5), now), null, name);
    assert.match(stopped(t, ago(26), now), /every 12 hours/, name);
  }
});

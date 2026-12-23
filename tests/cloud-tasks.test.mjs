// On 2026-12-23 fourteen cloud tasks were gone and nobody knew since when (docs/adr/0040).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TASKS, issueTitle, stopped, watchTasks } from "../lib/cloud-tasks.mjs";
import { sections } from "../lib/needs-you.mjs";

const now = Date.parse("2026-12-24T12:00:00Z");
const ago = (h) => new Date(now - h * 3_600_000).toISOString();
const task = { name: "x", title: "Flisk: x", every: 6 };

test("a task that ran within four of its intervals is fine, an older or silent one is not", () => {
  assert.equal(stopped(task, ago(23), now), null);
  assert.match(stopped(task, ago(25), now), /Its last run was 2026-12-23 11:00 UTC/);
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

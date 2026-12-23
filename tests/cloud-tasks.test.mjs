// On 2026-12-23 fourteen cloud tasks were gone and nobody knew since when (docs/adr/0040).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TASKS, issueTitle, stopped } from "../lib/cloud-tasks.mjs";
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

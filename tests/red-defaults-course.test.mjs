// Only a report of a course step gets the place that is kept for course reports (docs/adr/0048, point 9).
import { test } from "node:test";
import assert from "node:assert/strict";
import { inTurn } from "../lib/red-defaults.mjs";

const check = (repo) => ({ repo, failing: ["ci"] });
const trace = (repo, app = "chat") => ({ repo, failing: [`Trace group 0123456789abcdef: ${app} /x error, 1 events.${app === "course" ? " Translate: step translate failed, a learner says. The lab's command is in flisk-sh/learn, content/labs." : ""}`.replace(": course ", ": learn ")] });
const runs = Array.from({ length: 48 }, (_, i) => new Date(Date.parse("2026-12-24T03:20:00Z") + i * 6 * 3_600_000).toISOString()); // when the fixer runs

test("the list of 2026-12-25, 02:49 UTC: an error of Learn itself does not take the place of a course report", () => {
  const translate = { repo: "translate", failing: [...trace("x", "translate").failing, ...trace("x", "translate").failing, ...trace("x", "course").failing] };
  const list = [...["secrets", "releases", "pages", "ads", "browser"].map(check), trace("learn", "learn"), translate, ...["flisk-inference", "chat", "grow", "bot"].map((r) => trace(r))];
  for (const at of runs) {
    const taken = inTurn(list, at).red.slice(0, 4);
    const course = taken.find((r) => r.repo === "translate");
    assert.ok(course, at);
    assert.match(course.failing[0], /a learner says/);
  }
});

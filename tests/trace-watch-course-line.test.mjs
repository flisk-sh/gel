// The fixer left a course report because the lab's command answered 200, although the answer was the reported mistake (docs/adr/0048, 4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { entryText } from "../lib/trace-watch.mjs";

const group = { id: "31aa4aaea2aefede", app: "learn", route: "/labs/<n>-salon-build", kind: "unexpected", count: 1, first: "2026-12-24T16:09:55Z", last: "2026-12-24T16:09:55Z" };

test("the line of a course report tells the fixer to judge the answer", () => {
  const line = entryText({ ...group, says: "Translate: step translate failed, a learner says" });
  assert.match(line, /The lab's command is in flisk-sh\/learn, content\/labs\. Judge what the command answers, not that it answers/);
  assert.match(line, /an open issue of this repository names/);
});

test("the line of another error does not name a lab", () => {
  assert.doesNotMatch(entryText(group), /lab's command|Judge what/);
});

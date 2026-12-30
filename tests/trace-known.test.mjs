// A line of the fix list names a mistake that was repaired before, and the guide says what repaired it (docs/adr/0134).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KNOWN, knownMistake } from "../lib/trace-known.mjs";
import { entryText, facts } from "../lib/trace-watch.mjs";

const group = (why) => ({ id: "39a359ca375e9035", app: "chat", repo: "flisk-sh/chat", route: "/", kind: "error", why, count: 2, first_seen: "2026-12-29T10:00:00Z", last_seen: "2026-12-29T11:00:00Z", commits: [] });

test("each known mistake is found by the words it came with", () => {
  for (const [why, name] of [
    ["Worker exceeded CPU time limit.", "cpu-used-up"],
    ["summary: a-model failed: this site's share of the daily free allocation is used up", "free-ai-used-up"],
    ["prices were not read by Workers AI: Unexpected end of JSON input", "model-answer-cut"],
    ["URIError: URI malformed", "broken-address"],
    ["browser: TypeError: read of a missing value", "value-missing-in-the-page"],
    ["TypeError: x is not a function", null],
    ["Unexpected end of JSON input", null], // no model in it: any cut answer says so
    [undefined, null],
  ]) assert.equal(knownMistake({ why }), name, String(why));
});

test("the line names the mistake and nothing of the error's text", () => {
  const text = entryText(facts(group("prices were not read by Workers AI: Unexpected end of JSON input, call 555-0100")));
  assert.match(text, /Looks like a known mistake: model-answer-cut, see docs\/trace-groups\.md/);
  assert.doesNotMatch(text, /prices|JSON input|555/);
  assert.doesNotMatch(entryText(facts(group("something new"))), /known mistake/);
});

test("the guide has a row for each known mistake, and no other", () => {
  const guide = readFileSync(new URL("../docs/trace-groups.md", import.meta.url), "utf8");
  const part = guide.slice(guide.indexOf("## Known mistakes"), guide.indexOf("## What we learned"));
  assert.deepEqual([...part.matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]).sort(), KNOWN.map(([n]) => n).sort());
});

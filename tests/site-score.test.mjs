// gel.flisk.si/score/ shows every rule with its misses, and the built page belongs to the committed numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scorePage } from "../site/score.mjs";

const site = (f) => readFileSync(join(import.meta.dirname, "../site", f), "utf8");
const report = JSON.parse(site("fix-score.json"));
const rule = (fixer, merged, firstTry, turnedDown = 0, reverted = 0) => ({ fixer, proposed: merged + turnedDown, merged, firstTry, open: 0, turnedDown, reverted });

test("the committed page is the one these numbers give, and the front page and the sitemap lead to it", () => {
  assert.equal(site("public/score/index.html"), scorePage(report));
  assert.ok(site("public/index.html").includes('href="/score/"'));
  const pages = [...site("public/sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  assert.deepEqual(pages, ["/", "/score/"]);
});

test("no rule is left out, and the page says whose repositories these are", () => {
  const page = scorePage(report);
  for (const r of report.fixers) assert.ok(page.includes(`<code>${r.fixer}</code>`), r.fixer);
  assert.match(page, /made in Flisk's own repositories/);
});

test("the weakest rule comes first, and every kind of miss is named", () => {
  const page = scorePage({ at: "2026-12-27T08:00:00Z", days: 30, fixers: [rule("workflow-timeouts", 10, 10), rule("html-sanitization", 9, 6, 1, 1), rule("crawl-loop", 0, 0, 1), rule("stale-lockfile", 0, 0)] });
  assert.ok(page.indexOf("<code>html-sanitization</code>") < page.indexOf("<code>workflow-timeouts</code>"));
  assert.match(page, /6 of 10<span>2 reworked, 1 closed, 1 undone</);
  assert.match(page, /GEL gets 76% of its fixes right the first time/, "16 of 21");
  assert.ok(page.indexOf("Too few fixes to judge") < page.indexOf("<code>crawl-loop</code>"));
});

test("a rule without a description stops the build", () => {
  assert.throws(() => scorePage({ at: "2026-12-27T08:00:00Z", days: 30, fixers: [rule("no-such-rule", 1, 1)] }), /no description/);
});

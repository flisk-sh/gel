// founder#212: a person's line on flisk.si stood next to GEL's own line on it, and the update dropped GEL's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { render, keepWords } from "../lib/fix-privacy-page.mjs";

test("a person's line and GEL's line about the same host both stay when they stood side by side", () => {
  const facts = { tables: {}, browserStorage: { localStorage: [], sessionStorage: [], indexedDB: [] }, cookies: [], lifetimes: {}, thirdParty: ["flisk.si"], scripts: ["flisk.si/assets/bar.js"], fliskSans: false, signIn: null, publicText: [] };
  const own = "- flisk.si (a script: flisk.si/assets/bar.js)", hand = "- flisk.si and raw.githubusercontent.com (the typefaces)";
  const text = render(facts, { date: "2026-12-19" });
  const next = render({ ...facts, cookies: ["sid"] }, { date: "2026-12-20" });
  const both = keepWords(text.replace(own, `${own}\n${hand}`), next);
  assert.ok(both.includes(own) && both.includes(hand));
  assert.equal(both.split(own).length, 2);
  const only = keepWords(text.replace(own, hand), next); // the person rewrote GEL's line: theirs stands alone
  assert.ok(!only.includes(own) && only.includes(hand));
});

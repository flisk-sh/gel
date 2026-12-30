import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hitsFor } from "../guards/event-key/index.mjs";
import { askForKey, fixEventKey } from "../lib/fix-event-key.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const lines = (t) => hitsFor("a.js", t).map((h) => h.line);
const fix = (t) => askForKey(t, lines(t)).text;

test("the handler throws on an event without a key before the fix, and answers no after it", () => {
  const code = "(e) => e.key.length === 1 && !e.ctrlKey", make = (t) => new Function(`return ${t}`)();
  assert.throws(() => make(code)({}), TypeError);
  assert.deepEqual([{}, { key: "a" }, { key: "Enter" }].map(make(fix(code))), [false, true, false]);
});

test("every use on a line and over lines is changed, and nothing else", () => {
  assert.equal(fix("addEventListener('keydown', (e) => { if (e.key.length === 1 || e.key.startsWith('F')) go(e.key); });"), "addEventListener('keydown', (e) => { if (e.key?.length === 1 || e.key?.startsWith('F')) go(e.key); });");
  assert.equal(fix("const on = (event: KeyboardEvent) => event.key\n  .startsWith('F');\n"), "const on = (event: KeyboardEvent) => event.key\n  ?.startsWith('F');\n");
  const kept = "const names = list.map((e) => e.key.length);\nconst s = \"(e) => e.ctrlKey && e.key.length\";\naddEventListener('keydown', (e) => e.keys.length);\n";
  assert.equal(fix(kept), kept);
});

test("a handler around a list does not make the list's entries key events, and a bundle is left alone", () => {
  assert.deepEqual(lines("addEventListener('keydown', (ev) => {\n  if (ev.key === 'a') show(rows.map((e) => e.key.length));\n});\n"), []);
  assert.deepEqual(lines(`${"x;".repeat(1500)}addEventListener('keydown', (e) => e.key.length);\n`), []);
});

test("a result that goes on to other code is left for a person, because it would throw there", () => {
  for (const t of [
    "onkeydown = (e) => { const k = e.key.toLowerCase(); if (k.startsWith('a')) go(); };\n",
    "onkeydown = (e) => { run(e.key.toUpperCase()); };\n",
    "onkeydown = (e) => { (e.key.trim()).length; };\n",
  ]) { const res = askForKey(t, lines(t)); assert.deepEqual([res.text, res.done, res.left.length], [t, 0, 1], t); }
  assert.equal(fix("onkeydown = (e) => { switch (e.key.toLowerCase()) { case 'a': go(); } if ('k' === e.key.toLowerCase()) go(); };"), "onkeydown = (e) => { switch (e.key?.toLowerCase()) { case 'a': go(); } if ('k' === e.key?.toLowerCase()) go(); };");
  assert.equal(fix("onkeydown = (e) => { if (e.key.toLowerCase().startsWith('arrow')) go(); };"), "onkeydown = (e) => { if (e.key?.toLowerCase().startsWith('arrow')) go(); };");
});

test("the fixer writes the file and reports what it did", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-key-"));
  try {
    writeFileSync(join(dir, "a.js"), "onkeydown = (e) => e.key.length;\n");
    assert.deepEqual(fixEventKey(dir, hitsFor("a.js", "onkeydown = (e) => e.key.length;\n")), { files: ["a.js"], fixed: 1, unresolved: [] });
    assert.equal(readFileSync(join(dir, "a.js"), "utf8"), "onkeydown = (e) => e.key?.length;\n");
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual([FIXERS["event-key"].autoMerge, FIXERS["event-key"].checked, outsideOf("event-key", ["src/a.tsx", "index.html"])], [true, true, ["index.html"]]);
});

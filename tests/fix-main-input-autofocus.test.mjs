// A page opens with the cursor in its main box (docs/adr/0130). The good and bad pages are in guards/main-input-autofocus/cases.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { run } from "../guards/main-input-autofocus/index.mjs";
import { fixMainInput, withAutofocus } from "../lib/fix-main-input-autofocus.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const scan = (file, text) => run({ files: [file], read: () => text }).findings;

test("the word goes at the end of the tag, on every page of the file, and the guard is content", () => {
  const src = 'const a = `<h1>Rank</h1><input id="u" type="url" title="${n > 1 ? "a > b" : ""}" required>`;\nconst b = `<h1>Ask</h1><textarea name="q"></textarea>`;\nconst c = `<h1>Find</h1><input id="q" />`;\n';
  const res = withAutofocus("src/page.js", src);
  assert.equal(res.fixed, 3);
  assert.match(res.text, /" required autofocus>`/);
  assert.match(res.text, /<textarea name="q" autofocus><\/textarea>/);
  assert.match(res.text, /<input id="q" autofocus \/>/);
  assert.deepEqual([scan("src/page.js", src).map((f) => f.line), scan("src/page.js", res.text)], [[1, 2, 3], []]);
  assert.deepEqual(withAutofocus("src/page.js", res.text), { text: res.text, fixed: 0 });
});

test("only one box of a page gets it", () => {
  const { text, fixed } = withAutofocus("index.html", '<h1>Check</h1><input id="a"><input id="b">');
  assert.deepEqual([text, fixed], ['<h1>Check</h1><input id="a" autofocus><input id="b">', 1]);
});

test("the change brings its test, in the runner of the repository, and leaves a person's test alone", () => {
  const repo = (extra = {}) => {
    const root = mkdtempSync(join(tmpdir(), "gel-focus-"));
    const files = { "public/index.html": '<h1>Check</h1><input id="a">', "tests/a.test.ts": 'import { test } from "bun:test";\n', ...extra };
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
    return [root, Object.keys(files)];
  };
  const found = [{ file: "public/index.html", line: 1 }];
  const [root, tree] = repo();
  assert.deepEqual(fixMainInput(root, found, tree), { files: ["public/index.html", "tests/autofocus.test.ts"], fixed: 1, unresolved: [] });
  const written = readFileSync(join(root, "tests/autofocus.test.ts"), "utf8");
  assert.match(written, /from "bun:test"/);
  assert.match(written, /const PAGES: string\[\] = \["\.\.\/public\/index\.html"\];/);
  const [own, list] = repo({ "tests/autofocus.test.ts": "// mine\n" });
  assert.deepEqual(fixMainInput(own, found, list).files, ["public/index.html"]);
});

test("the loop runs it, checks it and may only change pages, code and its own test", () => {
  const f = FIXERS["main-input-autofocus"];
  assert.deepEqual([f.autoMerge, f.checked, f.inPr], [true, true, false]);
  assert.deepEqual(outsideOf("main-input-autofocus", ["index.html", "src/a.ts", "tests/autofocus.test.ts", "tests/a.test.ts", "package.json"]), ["tests/a.test.ts", "package.json"]);
  assert.match(readFileSync(new URL("../.github/workflows/autofix.yml", import.meta.url), "utf8"), /fixer: \[[^\]]*\bmain-input-autofocus\b/);
});

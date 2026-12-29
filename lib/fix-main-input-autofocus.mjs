// The fixer for main-input-autofocus (docs/adr/0130): the box a page is there for gets the word `autofocus`, as the last attribute of its tag, because
// code and tests look for the first ones (`<input id="q"`). It brings its test (ADR 0037): `autofocus.test.*` beside the repository's nearest test.
import { readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { isPage, mainInputs } from "../guards/main-input-autofocus/index.mjs";
import { nearestTest } from "./site-chrome-test.mjs";

/** Pure: { text, fixed }: every main box of the file with autofocus. */
export function withAutofocus(file, text) {
  const boxes = mainInputs(file, text);
  let out = text;
  for (const b of boxes.toReversed()) out = `${out.slice(0, b.at)}${b.tag.replace(/\s*(\/?>)$/, (_, end) => ` autofocus${end === "/>" ? " />" : ">"}`)}${out.slice(b.end)}`;
  return { text: out, fixed: boxes.length };
}

const MARK = "// Written by GEL (flisk-sh/gel ADR 0130)";
const pagesOf = (text) => { const m = /^const PAGES(?:: string\[\])? = (\[.*\]);$/m.exec(text ?? ""); try { return m ? JSON.parse(m[1]) : []; } catch { return []; } };

/** Pure: the tests for the pages one run changed, as [{ path, content }]. A file of that name GEL did not write is left alone. */
export function focusTests(pages, tree, read) {
  const groups = new Map();
  for (const page of pages) {
    const near = nearestTest(page, tree, read);
    if (!near) continue;
    if (!groups.has(near.dir)) groups.set(near.dir, { ...near, pages: [] });
    groups.get(near.dir).pages.push(page);
  }
  const out = [];
  for (const { dir, ext, runner, pages: own } of groups.values()) {
    const path = posix.join(dir, `autofocus${ext}`), old = read(path);
    if (old != null && !old.startsWith(MARK)) continue;
    const kept = pagesOf(old).filter((p) => read(posix.join(dir, p)) != null);
    const list = [...new Set([...kept, ...own.map((p) => posix.relative(dir, p))])].sort((a, b) => (a < b ? -1 : 1));
    const ts = /ts$/.test(ext), node = runner === "node:test";
    const lost = "PAGES.filter((file) => !/\\sautofocus[\\s>]/.test(read(file)))";
    out.push({ path, content: `${MARK}. A visitor can type as soon as the page opens.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${runner}";`}

// pages that are there for one box: paste a link, search, ask
const PAGES${ts ? ": string[]" : ""} = ${JSON.stringify(list)};
const read = (file${ts ? ": string" : ""}) => readFileSync(join(import.meta.dirname, file), "utf8");

test("the main box has the cursor when the page opens", () => {
  ${node ? `assert.deepEqual(${lost}, []);` : `expect(${lost}).toEqual([]);`}
});
` });
  }
  return out;
}

/** findings: main-input-autofocus findings ({ file, line }). Returns { files, fixed, unresolved }. */
export function fixMainInput(root, findings, tree = []) {
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const files = [];
  let fixed = 0;
  for (const file of new Set(findings.map((f) => f.file))) {
    const text = isPage(file) ? read(file) : null;
    const res = text == null ? { fixed: 0 } : withAutofocus(file, text);
    if (!res.fixed) continue;
    writeFileSync(join(root, file), res.text);
    files.push(file);
    fixed += res.fixed;
  }
  for (const t of focusTests([...files], tree, read)) { writeFileSync(join(root, t.path), t.content); files.push(t.path); }
  return { files, fixed, unresolved: [] };
}

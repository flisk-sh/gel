// The fixer for crawl-loop (ADR 0041): a link to the site's own search, with words taken from the page, becomes a form button.
//   <a class="btn" href="${esc(more)}">More like this</a>
//   ->  ${gelGo(esc(more), `class="btn"`)}More like this</span></button></form>
// A click leads to the same address (a GET form with one hidden field per part of the query), and a crawler that follows links
// finds none. The button is unstyled and wraps a <span> that keeps the link's attributes, so a class keeps its look; a rule
// written for `a` elements (`.pager a`) no longer applies, which the pull request says. `rel` and `target` are dropped.
// Only the links the guard reports are touched, and the helper is added once to each file that needs it.
// The change brings its test (ADR 0037): `crawl-loop.test.*` beside the repository's nearest test, in that test's runner. It reads
// the page sources, so it needs no route or environment: each page GEL changed still builds its searches with the helper.
import { readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { loops, repoBuilders, isSource } from "../guards/crawl-loop/index.mjs";
import { nearestTest } from "./site-chrome-test.mjs";

export const HELPER = `
// gel:crawl-loop a search as a form button, not a link a crawler can follow (flisk-sh/gel ADR 0041). A click leads to the same address.
function gelGo(href = '', attrs = '') {
  const e = (s = '') => s.replace(/[&<>"']/g, (c) => \`&#\${c.charCodeAt(0)};\`);
  const [path, query = ''] = href.replace(/&amp;/g, '&').split('#')[0].split('?');
  const fields = Array.from(new URLSearchParams(query)).map(([k, v]) => \`<input type="hidden" name="\${e(k)}" value="\${e(v)}">\`).join('');
  return \`<form action="\${e(path || '/')}" method="get" style="display:contents">\${fields}<button type="submit" style="all:unset;cursor:pointer;outline:revert"><span\${attrs ? \` \${attrs}\` : ''}>\`;
}
`;
const CLOSE = "</span></button></form>";

/** Pure: `text` with each reported link as a form button. Returns { text, fixed, unresolved: [{ line, why }] }. */
export function toButtons(text, fns = new Set()) {
  const unresolved = [];
  let out = text, fixed = 0;
  // last link first, so the positions of the earlier ones stay true
  for (const l of loops(text, fns).reverse()) {
    const close = out.indexOf("</a>", l.end);
    if (close < 0 || out.slice(l.end, close).includes("<a")) { unresolved.push({ line: l.line, why: "the end of the link was not found" }); continue; }
    const rest = `${l.attrs.slice(0, l.href.at)}${l.attrs.slice(l.href.end)}`.replace(/\s(?:rel|target)=(["'])[^"'$]*\1/g, "").replace(/\s+/g, " ").trim();
    const whole = /^\$\{([\s\S]*)\}$/.exec(l.href.value);
    const href = whole && l.why !== l.href.value ? whole[1] : `\`${l.href.value}\``;
    const open = `\${gelGo(${href}${rest ? `, \`${rest}\`` : ""})}`;
    out = `${out.slice(0, l.start)}${open}${out.slice(l.end, close)}${CLOSE}${out.slice(close + 4)}`;
    fixed++;
  }
  if (fixed && !/\bfunction gelGo\(/.test(out)) out = `${out.replace(/\n*$/, "\n")}${HELPER}`;
  return { text: out, fixed, unresolved };
}

const MARK = "// Written by GEL (flisk-sh/gel ADR 0041)";
const pagesOf = (text) => { const m = /^const PAGES(?:: string\[\])? = (\[.*\]);$/m.exec(text ?? ""); try { return m ? JSON.parse(m[1]) : []; } catch { return []; } };

/** Pure: the test for the page sources one run changed, as [{ path, content }]. A file of that name GEL did not write is left alone. */
export function loopTests(pages, tree, read) {
  const groups = new Map();
  for (const page of pages) {
    const near = nearestTest(page, tree, read);
    if (!near) continue;
    if (!groups.has(near.dir)) groups.set(near.dir, { ...near, pages: [] });
    groups.get(near.dir).pages.push(page);
  }
  const out = [];
  for (const { dir, ext, runner, pages: own } of groups.values()) {
    const path = posix.join(dir, `crawl-loop${ext}`);
    const old = read(path);
    if (old != null && !old.startsWith(MARK)) continue;
    const kept = pagesOf(old).filter((p) => read(posix.join(dir, p)) != null);
    const list = [...new Set([...kept, ...own.map((p) => posix.relative(dir, p))])].sort((a, b) => (a < b ? -1 : 1));
    const ts = /ts$/.test(ext);
    const node = runner === "node:test";
    const none = (expr) => (node ? `assert.deepEqual(${expr}, []);` : `expect(${expr}).toEqual([]);`);
    out.push({ path, content: `${MARK}. It reads the page sources; what a route answers is for the tests beside it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${runner}";`}

// pages where a link to the site's own search, with words taken from the page, was made a form button
const PAGES${ts ? ": string[]" : ""} = ${JSON.stringify(list)};
const read = (file${ts ? ": string" : ""}) => readFileSync(join(import.meta.dirname, file), "utf8");

test("a search for words from the page is a form button, not a link a crawler can follow", () => {
  ${none('PAGES.filter((file) => !read(file).includes("function gelGo(") || !read(file).includes("${gelGo("))')}
});
` });
  }
  return out;
}

/** findings: crawl-loop findings ({ file, line }). Returns { files, fixed, unresolved }. */
export function fixCrawlLoop(root, findings, tree = []) {
  const read = (f) => { try { return readFileSync(join(root, f), "utf8"); } catch { return null; } };
  const fns = repoBuilders(tree, read);
  const files = [], unresolved = [];
  let fixed = 0;
  for (const file of [...new Set(findings.map((f) => f.file))]) {
    const text = isSource(file) ? read(file) : null;
    if (text == null) { unresolved.push({ file, line: 1, why: "not a page source GEL can read" }); continue; }
    const res = toButtons(text, fns);
    for (const u of res.unresolved) unresolved.push({ file, ...u });
    if (!res.fixed) continue;
    writeFileSync(join(root, file), res.text);
    files.push(file);
    fixed += res.fixed;
  }
  for (const t of loopTests(files, tree, read)) { writeFileSync(join(root, t.path), t.content); files.push(t.path); }
  return { files, fixed, unresolved };
}

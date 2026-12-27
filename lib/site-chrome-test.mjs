// gel:no-site-chrome code that writes tests about pages, not a page
// The test site-chrome brings to a repository with the pages it changes (ADR 0037). Pure: no I/O.
// It reads the page sources, so it needs no route, database or environment of the repository: each page loads the shared bar
// (and the footer.js GEL gave it) and no page loads one twice, and a page that must stay bare does not load them.
import { posix } from "node:path";
import { BAR, FOOTER } from "../house/flisk/site-chrome/index.mjs";

const MARK = "// Written by GEL (flisk-sh/gel ADR 0037)";
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const RUNNER = /^import\b[^;\n]*\bfrom\s+["'](bun:test|node:test|vitest)["']/m;
const IN_TESTS = /(^|\/)(tests?|__tests__)\//; // a repository's test run always reads these; a test under scripts/ it may not
const SKIP = /(^|\/)(node_modules|dist|build|vendor|fixtures?|e2e|evals)\//;

const shared = (a, b) => { const x = a.split("/"), y = b.split("/"); let n = 0; while (n < x.length - 1 && n < y.length - 1 && x[n] === y[n]) n++; return n; };

/** The repository's test nearest to `path` whose runner GEL can write for: { dir, ext, runner }, or null. */
export function nearestTest(path, list, read) {
  const tests = list.filter((f) => TEST.test(f) && !SKIP.test(f)).sort((a, b) => shared(b, path) - shared(a, path) || IN_TESTS.test(b) - IN_TESTS.test(a) || a.split("/").length - b.split("/").length || (a < b ? -1 : 1));
  for (const file of tests.slice(0, 20)) { // each one is an API call
    const runner = RUNNER.exec(read(file) ?? "")?.[1];
    if (runner) return { dir: posix.dirname(file), ext: TEST.exec(file)[0].replace(/x$/, ""), runner };
  }
  return null;
}

const list = (text, name) => { const m = new RegExp(`^const ${name}: string\\[\\] = (\\[.*\\]);$|^const ${name} = (\\[.*\\]);$`, "m").exec(text ?? ""); try { return m ? JSON.parse(m[1] ?? m[2]) : []; } catch { return []; } };

function source({ runner, ext, bar, footer, bare }) {
  const type = /ts$/.test(ext) ? ": string[]" : "";
  const str = type ? ": string" : "";
  const node = runner === "node:test";
  const same = (a, b) => (node ? `assert.deepEqual(${a}, ${b});` : `expect(${a}).toEqual(${b});`);
  return `${MARK}. It reads the page sources; what a route answers is for the tests beside it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
${node ? 'import { test } from "node:test";\nimport assert from "node:assert/strict";' : `import { expect, test } from "${runner}";`}

const BAR = "${BAR}";
const FOOTER = "${FOOTER}";
// pages with the shared header, the ones that also take the shared footer, and pages that must stay without both
const WITH_BAR${type} = ${JSON.stringify(bar)};
const WITH_FOOTER${type} = ${JSON.stringify(footer)};
const BARE${type} = ${JSON.stringify(bare)};

const read = (file${str}) => readFileSync(join(import.meta.dirname, file), "utf8");
const count = (text${str}, part${str}) => text.split(part).length - 1;
const twice = (file${str}) => read(file).split(/<!doctype html/i).some((page) => count(page, BAR) > 1 || count(page, FOOTER) > 1);

test("each page loads the shared Flisk header and footer, and none loads one twice", () => {
  ${same("WITH_BAR.filter((file) => !read(file).includes(BAR))", "[]")}
  ${same("WITH_FOOTER.filter((file) => !read(file).includes(FOOTER))", "[]")}
  ${same("WITH_BAR.filter(twice)", "[]")}
});

test("a page that must stay without them does not load them", () => {
  ${same("BARE.filter((file) => read(file).includes(BAR) || read(file).includes(FOOTER))", "[]")}
});
`;
}

/** The test files for the pages one run changes. pages: [{ path, bare, text }] with the text after the change. */
export function chromeTests(pages, files, read) {
  const groups = new Map(), none = [];
  for (const page of pages) {
    const near = nearestTest(page.path, files, read);
    if (!near) { none.push(page.path); continue; }
    if (!groups.has(near.dir)) groups.set(near.dir, { ...near, pages: [] });
    groups.get(near.dir).pages.push(page);
  }
  const out = [];
  for (const { dir, ext, runner, pages: own } of groups.values()) {
    // a file of that name GEL did not write stays as it is
    const path = ["site-chrome", "site-chrome-pages"].map((n) => posix.join(dir, n + ext)).find((p) => (read(p) ?? MARK).startsWith(MARK));
    if (!path) continue;
    const old = read(path);
    const rel = (p) => posix.relative(dir, p);
    const still = (names) => names.filter((n) => read(posix.join(dir, n)) != null);
    const merge = (name, now) => [...new Set([...still(list(old, name)).filter((n) => !own.some((p) => rel(p.path) === n)), ...now.map((p) => rel(p.path))])].sort((a, b) => (a < b ? -1 : 1));
    out.push({ path, content: source({
      runner, ext,
      bar: merge("WITH_BAR", own.filter((p) => !p.bare && p.text.includes(BAR))),
      footer: merge("WITH_FOOTER", own.filter((p) => !p.bare && p.text.includes(FOOTER))),
      bare: merge("BARE", own.filter((p) => p.bare && !p.text.includes(BAR) && !p.text.includes(FOOTER))),
    }) });
  }
  return { files: out, none };
}

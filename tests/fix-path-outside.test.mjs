import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { hitsFor } from "../guards/path-outside/index.mjs";
import { namesSeparator } from "../lib/fix-path-outside.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const fix = (t) => namesSeparator(t, hitsFor("a.ts", t).map((h) => h.line));
const file = (imports, body) => `${imports}\nexport const f = (root, file) => {\n${body}\n};\n`;

/** The fixed function, run with the real path module or the Windows one. */
const run = (t, mod = path) => new Function("path", "relative", "isAbsolute", "sep", `${t.replace(/^import.*$/gm, "").replace("export const f =", "return")}`)(mod, mod.relative, mod.isAbsolute, mod.sep);

const CHECK = file('import { isAbsolute, relative } from "node:path";', '  const rel = relative(root, file);\n  return rel.startsWith("..") || isAbsolute(rel);');

test("a name that begins with two dots is inside, and everything outside is still refused", () => {
  const before = run(CHECK), after = run(fix(CHECK).text), win = run(fix(CHECK).text, path.win32);
  assert.deepEqual([before("/p", "/p/..assets/a"), after("/p", "/p/..assets/a"), after("/p", "/p/..."), after("/p", "/p/a/../b")], [true, false, false, false]);
  for (const out of ["/", "/p2", "/q/x", "/p/../q", "/p/../..x"]) assert.equal(after("/p", out), true, out);
  assert.deepEqual([win("C:\\p", "C:\\p\\..assets"), win("C:\\p", "C:\\q"), win("C:\\p", "C:\\"), win("C:\\p", "D:\\p")], [false, true, true, true]);
});

test("each form is written so that it means the same in its place", () => {
  const body = (b, i = 'import path from "path";') => fix(file(i, `  const rel = path.relative(root, file);\n${b}`)).text.split("\n").at(-3);
  assert.equal(body('  if (!rel.startsWith("..") && !path.isAbsolute(rel)) return rel;'), '  if (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)) return rel;');
  assert.equal(body("  return rel.startsWith('..') && file;"), "  return (rel === '..' || rel.startsWith(`..${path.sep}`)) && file;");
  assert.equal(body('  return rel.startsWith("..") === true;'), '  return (rel === ".." || rel.startsWith(`..${path.sep}`)) === true;');
  assert.equal(body('  return !rel.startsWith("..") && rel !== "..";'), '  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && rel !== "..";');
  assert.equal(body('  return (rel === ".." && up) || rel.startsWith("..");'), '  return (rel === ".." && up) || rel === ".." || rel.startsWith(`..${path.sep}`);');
  assert.equal(body('  return a && rel.startsWith("..") || b;'), '  return a && (rel === ".." || rel.startsWith(`..${path.sep}`)) || b;');
});

test("sep joins the import that is there; a path with slashes needs none", () => {
  assert.match(fix(CHECK).text, /^import \{ isAbsolute, relative, sep \} from "node:path";\n/);
  const slashes = file('import { relative, sep } from "node:path";', '  const rel = relative(root, file).split(sep).join("/");\n  return rel.startsWith("..");');
  assert.match(fix(slashes).text, /return rel === "\.\." \|\| rel\.startsWith\("\.\.\/"\);/);
  const posix = file('import { posix } from "node:path";', '  const rel = posix.relative(root, file);\n  return rel.startsWith("..");');
  assert.match(fix(posix).text, /rel\.startsWith\("\.\.\/"\)/);
});

test("what it cannot prove is left as written, and a person merges the rest", () => {
  const taken = CHECK.replace("export", "const sep = 1;\nexport"), changed = CHECK.replace("relative(root, file)", "relative(root, file).toLowerCase()");
  for (const [t, why] of [[taken, /something else/], [changed, /which separator/]]) {
    const res = fix(t);
    assert.deepEqual([res.text, res.done], [t, 0]);
    assert.match(res.left[0].why, why);
  }
  assert.deepEqual([FIXERS["path-outside"].autoMerge, FIXERS["path-outside"].inPr], [false, false]);
  assert.deepEqual(outsideOf("path-outside", ["src/a.ts", "package.json"]), ["package.json"]);
});

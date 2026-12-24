import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bracketLine, sortLine, cutLine, execPathLine, runtimeOf, fixSonar, collectHits } from "../lib/fix-sonar.mjs";
import { run as guard } from "../guards/sonar-patterns/index.mjs";

test("bracketLine wraps a plain test in [[ ]]", () => {
  assert.equal(bracketLine('if [ -f "$x" ]; then'), 'if [[ -f "$x" ]]; then');
  assert.equal(bracketLine('  [ "$a" = "b" ] && echo hi'), '  [[ "$a" = "b" ]] && echo hi');
  assert.equal(bracketLine("true && [ -n \"$A\" ] || exit 1"), 'true && [[ -n "$A" ]] || exit 1');
});

test("bracketLine leaves what means something else in [[ ]]", () => {
  assert.equal(bracketLine('[ -f a -a -f b ]'), null); // -a is "and" in [ ]
  assert.equal(bracketLine('[ "$a" = *.txt ]'), null); // unquoted glob becomes a pattern in [[ ]]
  assert.equal(bracketLine('[ \\( -f a \\) ]'), null);
  assert.equal(bracketLine('[ -f a ] && [ -f b ]'), null); // two tests: left to a person
  assert.equal(bracketLine('echo "no test here"'), null);
});

test("sortLine adds a compare function that keeps string order", () => {
  assert.equal(sortLine("const a = [...xs].sort();"), "const a = [...xs].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));");
  assert.equal(sortLine("ys.split(\",\").toSorted( )"), "ys.split(\",\").toSorted((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))");
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  assert.deepEqual(["b", "B", "a", "ä"].sort(cmp), ["b", "B", "a", "ä"].sort());
});

// flisk-sh/gel#601: a typed array sorts by number, and the text comparator made [2, 10] into [10, 2].
test("a sort that may be on a typed array is left to a person", () => {
  for (const fn of ["sort", "toSorted"]) {
    for (const on of ["xs", "new Uint8Array([10, 2])", "Uint8Array.from([10, 2])", "Float64Array.of(10, 2)", "new Uint8Array([10, 2]).map((x) => x)", "xs.slice(1)", "xs.filter(Boolean)", "all[0]", "f()[0]", "o.k", "(await load())", "f('[', xs)", "my.Array.from(xs)", ""]) {
      assert.equal(sortLine(`const a = ${on}.${fn}();`), null, `${on}.${fn}()`);
    }
  }
  const root = mkdtempSync(join(tmpdir(), "gel-typed-"));
  const text = "export const a = new Uint8Array([10, 2]).sort();\nexport const b = new Uint8Array([10, 2]).toSorted();\nexport const c = [10, 9].sort();\n";
  writeFileSync(join(root, "t.mjs"), text);
  const res = fixSonar(root, collectHits(root, ["t.mjs"]));
  assert.equal(res.fixed, 1);
  assert.deepEqual(res.unresolved.map((u) => u.line), [1, 2]);
  assert.deepEqual(readFileSync(join(root, "t.mjs"), "utf8").split("\n").slice(0, 2), text.split("\n").slice(0, 2));
});

test("a sort on what is surely an Array is rewritten and keeps its order", () => {
  const xs = [10, 9, 1, 100];
  for (const on of ["[10, 9, 1, 100]", "[...xs]", "[...new Uint8Array(xs)]", "Array.from(new Uint8Array(xs))", "[...xs].map((x) => x * 2)", "xs.concat([3])", "xs.flatMap((x) => [x, x])", "Object.values({ a: 10, b: 9 })", "'10,(9'.split(',')", "'10(9'.split(/\\(/)", "Object.keys({ b: 1, a: 2 }).filter((k) => k !== ')')"]) {
    const line = `return ${on}.sort();`, next = sortLine(line);
    assert.ok(next, on);
    assert.deepEqual(new Function("xs", next)(xs), new Function("xs", line)(xs), on);
  }
});

test("fixSonar edits only reported lines and the guard then passes", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-sonar-"));
  mkdirSync(join(root, "scripts"));
  const sh = "scripts/run.sh", js = "scripts/list.mjs";
  writeFileSync(join(root, sh), '#!/usr/bin/env bash\nif [ -f x ]; then echo a; fi\n[ -f a -a -f b ] && echo both\n');
  writeFileSync(join(root, js), "export const names = (xs) => [...xs].sort();\n");
  const read = (f) => readFileSync(join(root, f), "utf8");
  const before = collectHits(root, [sh, js]);
  assert.equal(before.length, 3);
  const res = fixSonar(root, before);
  assert.equal(res.fixed, 2);
  assert.deepEqual(res.unresolved.map((u) => u.line), [3]);
  assert.match(read(sh), /if \[\[ -f x \]\]; then echo a; fi/);
  assert.match(read(sh), /\[ -f a -a -f b \]/);
  assert.match(read(js), /\[\.\.\.xs\]\.sort\(\(a, b\)/);
  const after = guard({ files: [sh, js], cfg: {}, read });
  assert.equal(after.findings.length, 1);
});

test("cutLine rewrites a per-line .*$ strip into indexOf and keeps what the regex kept", () => {
  const line = '  const code = sql.replace(/--.*$/gm, "");';
  const next = cutLine(line);
  assert.equal(next, '  const code = sql.split("\\n").map((l) => (l.includes("--") ? l.slice(0, l.indexOf("--")) + (l.endsWith("\\r") ? "\\r" : "") : l)).join("\\n");');
  const viaRegex = (sql) => sql.replace(/--.*$/gm, "");
  const viaCut = new Function("sql", `${next.trim().replace(/^const code = /, "return ")}`);
  for (const sql of ["SELECT 1; -- note\nALTER TABLE t ADD c; --x\n-- whole line\nno comment", "a -- b\r\nc\r\n", "", "----"]) assert.equal(viaCut(sql), viaRegex(sql));
});

test("cutLine leaves a regex it cannot prove the same", () => {
  assert.equal(cutLine('s.replace(/a.b.*$/gm, "")'), null); // metacharacter in the literal
  assert.equal(cutLine('s.replace(/--.*$/m, "")'), null); // no g: only the first line
  assert.equal(cutLine('s.replace(/--.*$/gim, "")'), null);
  assert.equal(cutLine('s.replace(/--.*$/gm, " ")'), null); // a replacement
});

test("the fixer rewrites the js-regex-backtracking finding in an .mjs file and lowers its baseline", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-fix-js-"));
  mkdirSync(join(root, "scripts"));
  writeFileSync(join(root, "scripts/m.mjs"), 'export const strip = (sql) => sql.replace(/--.*$/gm, "");\n');
  const hits = collectHits(root, ["scripts/m.mjs"]);
  assert.equal(hits.length, 1);
  assert.match(hits[0].message, /javascript:S5852/);
  const res = fixSonar(root, hits);
  assert.equal(res.fixed, 1);
  assert.deepEqual(collectHits(root, ["scripts/m.mjs"]), []);
  const strip = new Function("sql", readFileSync(join(root, "scripts/m.mjs"), "utf8").replace(/^export const strip = \(sql\) => /, "return ").replace(/;\n$/, ""));
  assert.equal(strip("a -- b\nc"), "a \nc");
});

const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-fix-path-"));
  for (const [f, text] of Object.entries(files)) { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), text); }
  return root;
};
const SCRIPT = '#!/usr/bin/env node\nimport { execFileSync } from "node:child_process";\nconst wrangler = (...args) => execFileSync("bunx", ["wrangler@4", ...args], { encoding: "utf8" });\n';
const DEPLOY = "on: push\njobs:\n  d:\n    steps:\n      - run: bun scripts/d1-migrate.mjs\n";

test("runtimeOf trusts only what every start of the file agrees on", () => {
  assert.equal(runtimeOf(repo({ "scripts/d1-migrate.mjs": SCRIPT, ".github/workflows/deploy.yml": DEPLOY }), "scripts/d1-migrate.mjs"), "bun");
  // started by bun in CI and by node from package.json: two runtimes, so nothing is rewritten
  assert.equal(runtimeOf(repo({ "scripts/d1-migrate.mjs": SCRIPT, ".github/workflows/deploy.yml": DEPLOY, "package.json": '{"scripts":{"m":"node scripts/d1-migrate.mjs"}}' }), "scripts/d1-migrate.mjs"), null);
  // imported by app code: it runs under whatever runs the importer
  assert.equal(runtimeOf(repo({ "scripts/d1-migrate.mjs": SCRIPT, ".github/workflows/deploy.yml": DEPLOY, "src/a.js": 'import { x } from "../scripts/d1-migrate.mjs";\n' }), "scripts/d1-migrate.mjs"), null);
  // imported by tests: counts only when the tests run under bun
  const tested = { "scripts/d1-migrate.mjs": SCRIPT, ".github/workflows/deploy.yml": DEPLOY, "test/m.test.js": 'import { adopt } from "../scripts/d1-migrate.mjs";\n' };
  assert.equal(runtimeOf(repo({ ...tested, "package.json": '{"scripts":{"test":"bun test"}}' }), "scripts/d1-migrate.mjs"), "bun");
  assert.equal(runtimeOf(repo({ ...tested, "package.json": '{"scripts":{"test":"node --test"}}' }), "scripts/d1-migrate.mjs"), null);
  // nothing starts it: the shebang says
  assert.equal(runtimeOf(repo({ "scripts/d1-migrate.mjs": SCRIPT }), "scripts/d1-migrate.mjs"), "node");
});

test("execPathLine swaps a bare bunx, bun or node for process.execPath only under that runtime", () => {
  const line = 'const w = (...a) => execFileSync("bunx", ["wrangler@4", ...a], { encoding: "utf8" });';
  assert.equal(execPathLine(line, "bun"), 'const w = (...a) => execFileSync(process.execPath, ["x", "wrangler@4", ...a], { encoding: "utf8" });');
  assert.equal(execPathLine('spawnSync("bunx", args, o)', "bun"), 'spawnSync(process.execPath, ["x", ...args], o)');
  assert.equal(execPathLine('spawn("bun", ["run", "x"])', "bun"), 'spawn(process.execPath, ["run", "x"])');
  assert.equal(execPathLine('execFileSync("node", ["x.js"])', "node"), 'execFileSync(process.execPath, ["x.js"])');
  assert.equal(execPathLine(line, "node"), null); // process.execPath is node there: `node x wrangler` would fail
  assert.equal(execPathLine(line, null), null);
  assert.equal(execPathLine('execFileSync("git", ["status"])', "bun"), null); // no binary GEL can name for git
  assert.equal(execPathLine('execSync("bunx wrangler")', "bun"), null); // a shell line
});

test("the fixer rewrites bunx in a script only bun starts and gives it a bun shebang", () => {
  const root = repo({ "scripts/d1-migrate.mjs": SCRIPT, ".github/workflows/deploy.yml": DEPLOY });
  const hits = collectHits(root, ["scripts/d1-migrate.mjs"]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].guard, "os-command-path");
  assert.equal(fixSonar(root, hits).fixed, 1);
  const text = readFileSync(join(root, "scripts/d1-migrate.mjs"), "utf8");
  assert.match(text, /^#!\/usr\/bin\/env bun\n/);
  assert.match(text, /execFileSync\(process\.execPath, \["x", "wrangler@4", \.\.\.args\]/);
  assert.deepEqual(collectHits(root, ["scripts/d1-migrate.mjs"]), []);
});

test("the fixer gives a bun shebang to a file already on `bun x` that only bun starts, and leaves it when node may", () => {
  const ON_BUN_X = '#!/usr/bin/env node\nimport { execFileSync } from "node:child_process";\nconst w = (...a) => execFileSync(process.execPath, ["x", "wrangler@4", ...a]);\n';
  const root = repo({ "scripts/d1-migrate.mjs": ON_BUN_X, ".github/workflows/deploy.yml": DEPLOY });
  const hits = collectHits(root, ["scripts/d1-migrate.mjs"]);
  assert.equal(hits.length, 1);
  assert.equal(fixSonar(root, hits).fixed, 1);
  assert.match(readFileSync(join(root, "scripts/d1-migrate.mjs"), "utf8"), /^#!\/usr\/bin\/env bun\n/);
  const mixed = repo({ "scripts/d1-migrate.mjs": ON_BUN_X, ".github/workflows/deploy.yml": DEPLOY, "package.json": '{"scripts":{"m":"node scripts/d1-migrate.mjs"}}' });
  assert.equal(fixSonar(mixed, collectHits(mixed, ["scripts/d1-migrate.mjs"])).fixed, 0);
});

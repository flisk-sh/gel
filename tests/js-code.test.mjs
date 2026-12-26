import { test } from "node:test";
import assert from "node:assert/strict";
import { boundNames, codeOnly, importsOf, withImport } from "../lib/js-code.mjs";

test("strings, templates, comments and regular expressions are blanked, and every character keeps its place", () => {
  const text = [
    "#!/usr/bin/env node",
    "const a = \"x // y\"; // hit",
    "const b = `hit ${ call({ a: `hit ${1}` }) } hit`;",
    "const c = s.replace(/[/\"'`]hit/g, '\\'hit'); /* hit",
    "hit */ const d = 6 / 2 / 1; const e = f(/hit\\//) / 2;",
    "return /hit/;",
  ].join("\n");
  const code = codeOnly(text);
  assert.equal(code.length, text.length);
  assert.ok(!code.includes("hit"), code);
  assert.deepEqual(code.split("\n").map((l) => l.length), text.split("\n").map((l) => l.length));
  for (const kept of ["const a =", "call({ a: `", "s.replace(/", "const d = 6 / 2 / 1; const e = f(/", ") / 2;"]) assert.ok(code.includes(kept), kept);
});

test("a quote that never closes ends with its line", () => {
  assert.match(codeOnly("<p>don't</p>\nnext()"), /\nnext\(\)$/);
});

test("imports are read as code, with their names", () => {
  const text = 'import a, { b as c } from "x";\nimport * as d from \'y\'\nimport type { T } from "t";\nconst s = `\nimport no from "z";\n`;\n';
  assert.deepEqual(importsOf(text).map((m) => [m.from, m.quote, m.semi, boundNames(m.clause)]), [
    ["x", '"', true, [{ name: "b", as: "c" }, { name: "default", as: "a" }]],
    ["y", "'", false, [{ name: "*", as: "d" }]],
  ]);
});

test("a name is added to the import that is there, else in the style of the last one", () => {
  const add = (t) => withImport(t, "sep", ["node:path", "path"]);
  assert.equal(add('import { join } from "path";\nx();\n'), 'import { join, sep } from "path";\nx();\n');
  assert.equal(add('import p, {\n  join,\n  dirname,\n} from "node:path";\n'), 'import p, {\n  join,\n  dirname,\n  sep,\n} from "node:path";\n');
  assert.equal(add("import fs from 'node:fs'\nx()\n"), "import fs from 'node:fs'\nimport { sep } from 'node:path'\nx()\n");
  assert.equal(add('import a from "./a.json" with { type: "json" };\n'), 'import a from "./a.json" with { type: "json" };\nimport { sep } from "node:path";\n');
  assert.equal(add('import { sep } from "node:path";\n'), 'import { sep } from "node:path";\n');
  assert.equal(add('import fs from "fs";\nconst sep = ",";\n'), null);
  assert.equal(add("const a = 1;\n"), null);
});

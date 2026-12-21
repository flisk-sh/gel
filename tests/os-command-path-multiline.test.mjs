import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/os-command-path/index.mjs";

const head = 'import { execFileSync, spawn } from "node:child_process";\n';

test("a call with the command on the next line is flagged on the command's line", () => {
  const text = `${head}const out = execFileSync(\n  "docker",\n  ["volume", "ls"],\n);\nspawn(\n\t'tilt', []);\n`;
  assert.deepEqual(hitsFor("src/a.ts", text).map((h) => h.line), [3, 7]);
});

test("a split call in a comment, a variable or an absolute path still passes", () => {
  const text = `${head}/**\n * execFileSync(\n *   "docker")\n */\nexecFileSync(\n  bin,\n);\nexecFileSync(\n  "/usr/bin/git",\n);\n`;
  assert.deepEqual(hitsFor("src/a.ts", text), []);
});

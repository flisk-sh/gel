import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { run } from "../guards/vite-client-types/index.mjs";
import { fixCodeScan, VITE_ENV } from "../lib/fix-codescan.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const VITE = JSON.stringify({ devDependencies: { vite: "^6.0.0" } });
const check = (files) => run({ files: Object.keys(files), read: (f) => files[f] ?? null });

test("each Vite TypeScript app without vite/client types is named by the file it needs", () => {
  // the restaurant example before flisk-sh/flisk-restaurant-example#112
  const r = check({
    "package.json": JSON.stringify({ workspaces: ["services/*/*"] }),
    "services/guest/reservation-app/package.json": VITE, "services/guest/reservation-app/index.html": "x", "services/guest/reservation-app/src/App.tsx": "import.meta.env.VITE_API\n",
    "services/operations/floor-app/package.json": VITE, "services/operations/floor-app/index.html": "x", "services/operations/floor-app/src/main.ts": "x\n",
    "services/kitchen/kitchen-api/package.json": JSON.stringify({ dependencies: { hono: "4" } }), "services/kitchen/kitchen-api/src/index.ts": "x\n",
  });
  assert.equal(r.pass, false);
  assert.deepEqual(r.findings.map((f) => f.file), ["services/guest/reservation-app/src/vite-env.d.ts", "services/operations/floor-app/src/vite-env.d.ts"]);
  assert.match(r.findings[0].message, /TS2339/);
});

test("a vite-env.d.ts, a tsconfig with vite/client, a JS app or a nested package's types count as their own", () => {
  assert.equal(check({ "a/package.json": VITE, "a/index.html": "x", "a/src/m.ts": "x", "a/src/vite-env.d.ts": '/// <reference types="vite/client" />\n' }).pass, true);
  assert.equal(check({ "package.json": VITE, "vite.config.mts": "x", "src/m.ts": "x", "tsconfig.app.json": '{"compilerOptions":{"types":["vite/client"]}}' }).pass, true);
  assert.equal(check({ "package.json": VITE, "index.html": "x", "src/m.js": "x" }).pass, true);
  // flisk-sh/flisk-cli lists vite for vitest only: no index.html or vite.config at its root, so it is no Vite app
  assert.equal(check({ "cli/package.json": VITE, "cli/tsconfig.json": "{}", "cli/src/a.ts": "x", "cli/templates/web/index.html": "x" }).pass, true);
  // a root workspace that lists vite does not borrow the types of an app nested inside it
  const r = check({ "package.json": VITE, "vite.config.ts": "x", "tsconfig.json": "{}", "app/package.json": VITE, "app/index.html": "x", "app/src/m.ts": "x", "app/src/vite-env.d.ts": '/// <reference types="vite/client" />' });
  assert.deepEqual(r.findings.map((f) => f.file), ["vite-env.d.ts"]);
  assert.equal(check({ "node_modules/x/package.json": VITE, "node_modules/x/a.ts": "x" }).pass, true);
});

test("the fixer writes only the missing file, and the guard then passes", () => {
  const files = { "web/package.json": VITE, "web/index.html": "<div id=app></div>", "web/src/main.ts": "console.log(import.meta.env.MODE)\n" };
  const root = mkdtempSync(join(tmpdir(), "gel-vite-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  const res = fixCodeScan("vite-client-types", root, check(files).findings);
  assert.deepEqual(res.files, ["web/src/vite-env.d.ts"]);
  assert.equal(res.fixed, 1);
  assert.equal(readFileSync(join(root, "web/src/vite-env.d.ts"), "utf8"), VITE_ENV);
  assert.deepEqual(outsideOf("vite-client-types", res.files), []);
  assert.equal(check({ ...files, "web/src/vite-env.d.ts": VITE_ENV }).pass, true);
  // a finding that names an existing file is left for a person, never overwritten
  writeFileSync(join(root, "web/src/vite-env.d.ts"), "// mine\n");
  const again = fixCodeScan("vite-client-types", root, [{ file: "web/src/vite-env.d.ts", line: 1 }]);
  assert.equal(again.fixed, 0);
  assert.equal(readFileSync(join(root, "web/src/vite-env.d.ts"), "utf8"), "// mine\n");
  assert.equal(existsSync(join(root, "web/vite-env.d.ts")), false);
  assert.equal(FIXERS["vite-client-types"].autoMerge, true);
  assert.deepEqual(outsideOf("vite-client-types", ["web/src/main.ts"]), ["web/src/main.ts"]);
});

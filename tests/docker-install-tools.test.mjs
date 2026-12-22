import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hitsFor } from "../guards/docker-hardening/index.mjs";
import { FIXERS } from "../lib/fixers.mjs";
import { dockerUnbuilt, fixCodeScan } from "../lib/fix-codescan.mjs";
import { failedRun, keepProvenInstalls, npmHasInstallScript, quietTool, repairLockHashes } from "../lib/docker-install.mjs";

const repo = (files) => {
  const root = mkdtempSync(join(tmpdir(), "gel-docker-install-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); }
  return root;
};
const none = () => false;

test("a global install gets --ignore-scripts when its package has no install script", () => {
  assert.equal(quietTool("RUN npm install -g nodemon", none), "RUN npm install --ignore-scripts -g nodemon");
  assert.equal(quietTool("RUN npm install -g @a/b@latest && npm cache clean --force", none), "RUN npm install --ignore-scripts -g @a/b@latest && npm cache clean --force");
});

test("npx --yes gets --ignore-scripts, also on the first line of a continued RUN", () => {
  assert.equal(quietTool('RUN npx --yes create-next-app@16.4.6 app --alias "@/*" \\', none), 'RUN npx --ignore-scripts --yes create-next-app@16.4.6 app --alias "@/*" \\');
  assert.equal(quietTool("RUN mkdir a && npx -y prisma@6.1.0 generate", none), "RUN mkdir a && npx --ignore-scripts -y prisma@6.1.0 generate");
});

test("a package with an install script, or no answer about it, is left", () => {
  assert.equal(quietTool("RUN npm install -g esbuild", () => true), null);
  assert.equal(quietTool("RUN npm install -g esbuild", () => null), null);
  assert.equal(quietTool("RUN npm install -g ok bad", (n) => n === "bad"), null);
  assert.equal(quietTool("RUN npx --yes bad x", () => true), null);
});

test("a line whose packages cannot be read, or that needs no change, is left", () => {
  assert.equal(quietTool("RUN npm install -g --prefix /opt tool", none), null);
  assert.equal(quietTool("RUN npm install -g $TOOL", none), null);
  assert.equal(quietTool("RUN npx prisma@6.1.0 generate", none), null);
  assert.equal(quietTool("RUN npm install --ignore-scripts -g nodemon", none), null);
});

test("the registry answer: scripts, none, and no answer", () => {
  const says = (status, v) => () => ({ status, stdout: JSON.stringify(v) });
  assert.equal(npmHasInstallScript("a", says(0, { name: "a", scripts: { test: "x" } })), false);
  assert.equal(npmHasInstallScript("a", says(0, { name: "a", scripts: { postinstall: "x" } })), true);
  assert.equal(npmHasInstallScript("a@^1", says(0, [{ name: "a" }, { name: "a", scripts: { install: "x" } }])), true);
  assert.equal(npmHasInstallScript("a", says(1, {})), null);
  assert.equal(npmHasInstallScript("a", () => ({ status: 0, stdout: "" })), null);
});

test("the fixer closes the guard's finding and asks about a package once", () => {
  const text = "FROM node:24\nRUN npm install -g nodemon\nRUN npm install -g nodemon\nUSER node\n";
  const root = repo({ Dockerfile: text });
  let asked = 0;
  assert.equal(fixCodeScan("docker-hardening", root, hitsFor("Dockerfile", text), [], { hasScript: () => { asked++; return false; } }).fixed, 2);
  assert.equal(asked, 1);
  assert.deepEqual(hitsFor("Dockerfile", readFileSync(join(root, "Dockerfile"), "utf8")), []);
});

const good = `sha512-${Buffer.alloc(64, 7).toString("base64")}`;
const other = `sha512-${Buffer.alloc(64, 9).toString("base64")}`;
const lock = (hash) => `{\n  "packages": {\n    "@a/b": ["@a/b@1.2.3", "", { "bin": { "b": "b" } }, "${hash}"],\n  }\n}\n`;

test("a bun.lock hash that is no digest gets the registry's, a well-formed one is never touched", () => {
  const short = good.slice(0, 20) + good.slice(21);
  assert.equal(repairLockHashes(lock(short), (s) => (s === "@a/b@1.2.3" ? good : null)), lock(good));
  assert.equal(repairLockHashes(lock(other), () => good), null);
  assert.equal(repairLockHashes(lock(short), () => null), null);
  assert.equal(repairLockHashes(lock(short), () => "sha512-short"), null);
});

test("a repaired bun.lock is an allowed file and is not built as an image", () => {
  assert.ok(FIXERS["docker-hardening"].allowed("web/bun.lock"));
  assert.ok(!FIXERS["docker-hardening"].allowed("web/package.json"));
  assert.deepEqual(dockerUnbuilt(["web/bun.lock"], () => { throw new Error("built"); }), []);
});

const broken = "FROM oven/bun:1.2\nCOPY package.json ./\nRUN bun install\nCOPY . .\nRUN bun run build\nCMD [\"bun\", \"start\"]\n";
const failsAt = (cmd) => () => { throw Object.assign(new Error("x"), { stderr: `ERROR: failed to solve: process "/bin/sh -c ${cmd}" did not complete successfully: exit code: 1` }); };

test("the RUN a build error names", () => {
  assert.deepEqual(failedRun('process "/bin/sh -c echo \\"a\\" &&   b" did not complete', 'FROM x\nRUN echo "a" && \\\n  b\n'), { line: 2, command: 'echo "a" && b' });
  assert.equal(failedRun("no source metadata", broken), null);
  assert.equal(failedRun('process "/bin/sh -c a" did not complete', "FROM x\nRUN a\nRUN a\n"), null);
});

test("an image that stops at the same later step keeps only its install fix", () => {
  const root = repo({ "web/Dockerfile": broken });
  assert.equal(keepProvenInstalls(root, "web/Dockerfile", failsAt("bun run build")), "bun run build");
  assert.equal(readFileSync(join(root, "web/Dockerfile"), "utf8"), broken.replace("RUN bun install", "RUN bun install --ignore-scripts"));
});

test("nothing is kept when the install is the failing step, the fix moves the failure, or there are more stages", () => {
  const kept = (text, build) => { const root = repo({ Dockerfile: text }); const r = keepProvenInstalls(root, "Dockerfile", build(root)); return [r, readFileSync(join(root, "Dockerfile"), "utf8") === text]; };
  assert.deepEqual(kept(broken, () => failsAt("bun install")), [null, true]);
  assert.deepEqual(kept(broken, (root) => () => failsAt(/--ignore-scripts/.test(readFileSync(join(root, "Dockerfile"), "utf8")) ? "bun install --ignore-scripts" : "bun run build")()), [null, true]);
  assert.deepEqual(kept(`FROM node:24 AS a\n${broken}`, () => failsAt("bun run build")), [null, true]);
});

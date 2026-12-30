// The loop runs a repository's own checks on a fix before it opens a pull request (docs/adr/0076).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { FIXERS } from "../lib/fixers.mjs";
import { IMAGE, checkPlan, checkText, selfCheck } from "../lib/self-check.mjs";

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "gel-check-"));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), typeof text === "string" ? text : JSON.stringify(text)); }
  return root;
}
const scripts = { build: "tsc", lint: "biome check .", test: "vitest run" };

/** A docker that runs nothing: `steps(side, cmd, times)` gives an exit code, `writes(side)` the files a build changes there. */
function fake({ steps = () => 0, writes = () => [], tracked = [], start = 0 } = {}) {
  const calls = [], times = {}, built = new Set();
  const docker = (args) => {
    calls.push(args);
    if (args[0] === "run") return { exit: start, out: "" };
    if (args[0] !== "exec" || !args.includes("-w")) return { exit: 0, out: "" };
    const side = args[args.indexOf("-w") + 1].split("/")[2], cmd = args.at(-1);
    if (args.includes("cat")) return { exit: 0, out: Buffer.from(`built ${cmd}`) };
    if (cmd.startsWith("git ls-files -s")) return { exit: 0, out: tracked.map((f) => `100644 abc 0\t${f}\0`).join("") };
    if (cmd.startsWith("git ls-files -z")) return { exit: 0, out: [...tracked].map((f) => `${(built.has(side) && writes(side).includes(f) ? "b" : "a").repeat(64)}  ${f}\0`).join("") };
    if (cmd.startsWith("git ")) return { exit: 0, out: "" };
    const n = (times[side + cmd] = (times[side + cmd] ?? 0) + 1);
    const exit = steps(side, cmd, n);
    if (/build/.test(cmd) && exit === 0) built.add(side);
    return { exit, out: "" };
  };
  return { docker, calls };
}
const check = (root, files, f, over = {}) => selfCheck({ root, files, allowed: (x) => x.endsWith(".js") || x.endsWith(".ts"), docker: f.docker, left: () => 300, name: "c", ...over });

test("each changed file is checked by the package it belongs to, with the tool of the nearest lockfile", () => {
  const root = repo({ "package.json": { scripts: { check: "x" } }, "bun.lock": "", "web/package.json": { scripts, devDependencies: { a: "1" } }, "cli/package.json": { scripts: { test: "t" } }, "cli/pnpm-lock.yaml": "", "web/src/a.ts": "", "cli/a.js": "" });
  assert.deepEqual(checkPlan(root, ["web/src/a.ts", "web/src/b.ts", "cli/a.js", "README.md"]), [
    { dir: "web", install: { dir: ".", cmd: "bun install --frozen-lockfile --ignore-scripts" }, steps: ["build", "lint", "test"].map((name) => ({ name, cmd: `bun run ${name}` })) },
    { dir: "cli", install: { dir: "cli", cmd: "corepack pnpm install --frozen-lockfile --ignore-scripts" }, steps: [{ name: "test", cmd: "corepack pnpm run test" }] },
  ]);
});

test("no packages need no lockfile, packages without one are not guessed, and gel.json wins", () => {
  assert.deepEqual(checkPlan(repo({ "package.json": { scripts: { test: "bun test" } } }), ["src/a.js"]), [{ dir: ".", install: null, steps: [{ name: "test", cmd: "bun run test" }] }]);
  assert.deepEqual(checkPlan(repo({ "package.json": { scripts, dependencies: { a: "^1" } } }), ["a.js"]), []);
  const root = repo({ "package.json": { scripts }, "bun.lock": "", "docs/gel.json": { verify: { install: "make deps", test: "make test" } } });
  assert.deepEqual(checkPlan(root, ["a.js"]), [{ dir: ".", install: { dir: ".", cmd: "make deps" }, steps: [{ name: "test", cmd: "make test" }] }]);
});

const one = () => repo({ "package.json": { scripts }, "bun.lock": "", "a.js": "" });

test("a step that only fails with the fix stops the pull request", () => {
  const r = check(one(), ["a.js"], fake({ steps: (side, cmd) => (side === "fixed" && /lint/.test(cmd) ? 1 : 0) }));
  assert.deepEqual(r.failed, ["`bun run lint` passes without the fix and fails with it"]);
  assert.deepEqual(r.passed, ["`bun run build`", "`bun run test`"]);
});

test("a step that fails without the fix too, a flaky one and a slow one do not", () => {
  const always = check(one(), ["a.js"], fake({ steps: (_, cmd) => (/test/.test(cmd) ? 1 : 0) }));
  assert.deepEqual([always.failed, always.unchecked], [[], ["`bun run test` fails without the fix too"]]);
  const flaky = check(one(), ["a.js"], fake({ steps: (side, cmd, n) => (side === "fixed" && /test/.test(cmd) && n === 1 ? 1 : 0) }));
  assert.deepEqual([flaky.failed, flaky.passed.length], [[], 3]);
  const slow = check(one(), ["a.js"], fake({ steps: (_, cmd) => (/test/.test(cmd) ? 124 : 0) }));
  assert.deepEqual([slow.failed, slow.unchecked], [[], ["`bun run test` took too long"]]);
  assert.match(check(one(), ["a.js"], fake(), { left: () => 0 }).unchecked[0], /stopped/, "no time left: nothing ran, and it says so");
});

test("built files that git tracks come along, and only those this fix made the build change", () => {
  const root = repo({ "package.json": { scripts }, "bun.lock": "", "a.js": "", "dist/a.js": "old" }), tracked = ["a.js", "dist/a.js", "dist/old.js", "dist/data.json", ".github/x.js"];
  const f = fake({ tracked, writes: (side) => (side === "fixed" ? [...tracked, "dist/untracked.js"] : ["dist/old.js"]) });
  const r = check(root, ["a.js"], f);
  assert.deepEqual(r.rebuilt, ["dist/a.js"]);
  assert.deepEqual(r.leftOut, ["a.js", "dist/old.js", "dist/data.json", ".github/x.js"]);
  assert.equal(readFileSync(join(root, "dist/a.js"), "utf8"), "built dist/a.js");
  assert.equal(readFileSync(join(root, "a.js"), "utf8"), "", "the fixer's own file is not replaced");
});

test("the container gets no variable of the job and no folder of the runner, and is always removed", () => {
  const f = fake({ steps: () => 1 });
  check(one(), ["a.js"], f);
  const run = f.calls.find((a) => a[0] === "run");
  assert.ok(run.includes(IMAGE) && /@sha256:[0-9a-f]{64}$/.test(IMAGE));
  for (const flag of ["-v", "--volume", "--mount", "--env-file", "--privileged", "--network"]) assert.ok(!f.calls.some((a) => a.includes(flag)), flag);
  for (const a of f.calls) a.forEach((x, i) => { if (x === "-e") assert.match(a[i + 1], /^(CI|HOME)=/); });
  assert.deepEqual(f.calls.at(-1), ["rm", "-f", "c"]);
  const dead = fake({ start: 1 });
  assert.match(check(one(), ["a.js"], dead).unchecked[0], /the check itself stopped: docker run exited 1/);
  assert.deepEqual(dead.calls.at(-1), ["rm", "-f", "c"]);
});

test("the pull request says what ran, what did not, and which files the build wrote", () => {
  const text = checkText({ passed: ["`bun run test`"], unchecked: ["`bun run lint` took too long"], rebuilt: ["dist/a.js"], leftOut: [] });
  assert.match(text, /they passed:\n\n- `bun run test`[\s\S]*Not checked before opening:\n\n- `bun run lint` took too long[\s\S]*- `dist\/a\.js`/);
});

test("the loop checks the fixers that edit program code, holds a failing fix and hands built files to a person", () => {
  assert.deepEqual(Object.keys(FIXERS).filter((n) => FIXERS[n].checked).sort(), ["crawl-loop", "event-key", "file-url-path", "html-sanitization", "main-input-autofocus", "mixed-words", "path-outside", "path-split"]);
  const src = readFileSync(new URL("../scripts/autofix.mjs", import.meta.url), "utf8");
  assert.match(src, /checked\?\.failed\.length\) \{[^\n]*alarm\(repo, checked\.failed\); continue;/);
  assert.match(src, /checked\?\.rebuilt\.length \? `\\n\\n\$\{PERSON\}/);
  assert.ok(src.indexOf("checkFix(repo, dir, report.files)") < src.indexOf("stageFix(g, dir, report.files)"));
});

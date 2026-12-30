// 2026-12-28: two tests of videos passed on 27 December and failed on the 28th, so every pull request there was red with no change to blame (docs/adr/0113).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { command, DAYS, failed, join, onlyLater, TITLE } from "../lib/day-watch.mjs";
import { counted } from "../lib/red-defaults.mjs";

const script = fileURLToPath(new URL("../scripts/day-watch.mjs", import.meta.url));
const pkg = (t) => ({ scripts: { test: t } });

// The watch runs on Ubuntu only (.github/workflows/day-watch.yml) and looks for git where Linux and macOS keep it. The other tests here run everywhere.
const unixOnly = process.platform === "win32" && "the day watch runs on Linux and macOS only";
test("a test that depends on the day is found, and one with a day of its own is not", { skip: unixOnly }, () => {
  const dir = mkdtempSync(path(tmpdir(), "day-watch-test-"));
  const git = (...a) => execFileSync("git", ["-C", path(dir, "shop"), "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a]);
  try {
    mkdirSync(path(dir, "shop/tests"), { recursive: true });
    const soon = new Date(Date.now() + (20 - Number(process.env.DAY_WATCH_DAYS ?? 0)) * 86_400_000).toISOString(); // from the real today, also when the watch runs this test
    writeFileSync(path(dir, "shop/package.json"), JSON.stringify(pkg("node --test tests/shop.test.mjs")));
    writeFileSync(path(dir, "shop/tests/shop.test.mjs"), `import assert from "node:assert/strict"; import { test } from "node:test"; import { execFile, execFileSync } from "node:child_process"; import { promisify } from "node:util"; import { statSync, utimesSync, writeFileSync } from "node:fs"; import { stat } from "node:fs/promises";
test("a file it writes is new, and one it dates keeps its date", async () => { const f = "note.txt", old = Date.now() - 9 * 86_400_000; writeFileSync(f, "x"); near(statSync(f).mtimeMs); near((await stat(f)).mtime.getTime()); utimesSync(f, old / 1000, new Date(old)); near(statSync(f).mtimeMs + 9 * 86_400_000); });
test("a clock it replaces and puts back", () => { const real = Date.now; Date.now = () => 5; assert.equal(Date.now(), 5); Date.now = real; near(new Date().getTime()); });
const asks = ["-e", "console.log(Date.now())"], bare = { env: { PATH: process.env.PATH }, encoding: "utf8" }, near = (o) => assert.ok(Math.abs(Number(o) - Date.now()) < 60_000, o);
test("a program it starts lives on the same day", async () => { near(execFileSync(process.execPath, asks, bare)); near(execFileSync(process.execPath, asks)); near((await promisify(execFile)(process.execPath, asks, bare)).stdout); });
test("the offer is open", () => assert.ok(Date.now() < Date.parse("${soon}")));
test("both ways to ask agree", () => { assert.ok(Math.abs(new Date().getTime() - Date.now()) < 1000); assert.ok(new Date() instanceof Date); assert.equal(new Date(0).getTime(), 0); assert.equal(typeof Date(), "string"); });
test("a day of its own", (t) => { t.mock.timers.enable({ apis: ["Date"], now: 5000 }); assert.equal(Date.now(), 5000); });
test("always red", () => assert.ok(false));`);
    execFileSync("git", ["init", "-q", path(dir, "shop")]); git("add", "-A"); git("commit", "-qm", "x");
    writeFileSync(path(dir, "repos"), "shop\n../x\n");
    execFileSync(process.execPath, [script, "look", "--repos", path(dir, "repos"), "--from", dir, "--out", path(dir, "out.json")], { env: { ...process.env, NODE_TEST_CONTEXT: "" } });
    assert.deepEqual(JSON.parse(readFileSync(path(dir, "out.json"), "utf8")), { shop: [{ days: 45, name: "the offer is open" }] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// The watch runs GEL's own tests, and the test above starts a second watch from the cloned repository: two copies of the clock in one process.
test("the clock loaded from two places moves a file's time once", { skip: unixOnly }, () => {
  const dir = mkdtempSync(path(tmpdir(), "day-watch-clock-"));
  try {
    const clock = fileURLToPath(new URL("../lib/day-watch-clock.mjs", import.meta.url));
    writeFileSync(path(dir, "copy.mjs"), readFileSync(clock));
    const code = 'const fs = require("node:fs"); fs.writeFileSync("note.txt", "x"); console.log(Math.abs(fs.statSync("note.txt").mtimeMs - Date.now()) < 60000)';
    const out = execFileSync(process.execPath, ["--import", clock, "--import", path(dir, "copy.mjs"), "-e", code], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, DAY_WATCH_DAYS: "45" } });
    assert.equal(out.trim(), "true");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("only a command we know is run, and never a shell", () => {
  assert.deepEqual(command(pkg("bun test"), "c.mjs"), ["bun", "test", "--preload", "c.mjs"]);
  assert.deepEqual(command(pkg("tsc && node --test tests/*.test.mjs"), "c.mjs"), ["node", "--import", "c.mjs", "--test", "--test-reporter=tap", "tests/*.test.mjs"]);
  for (const p of [null, pkg("vitest"), pkg("bun test; rm x"), pkg("bun test $(x)")]) assert.equal(command(p, "c.mjs", ["README.md"]), null);
});

test("the failures of both runners are read, and a run that stopped halfway says nothing", () => {
  assert.deepEqual(failed("(pass) a\n(fail) page > b [1.20ms]\n(fail) c [2s]\n\n 1 pass\n 2 fail\n"), ["page > b", "c"]);
  assert.deepEqual(failed("ok 1 - a\n    not ok 1 - inner\nnot ok 2 - b\n# pass 1\n# fail 1\n"), ["b"]);
  assert.equal(failed("(fail) b\nerror: killed"), null);
});

test("what fails today too is no matter of the day, and the first day it fails is named", () => {
  assert.deepEqual(onlyLater(["red"], [[3, ["red"]], [45, ["a", "b", "red"]]]), [{ days: 45, name: "a" }, { days: 45, name: "b" }]);
});

test("the list keeps to what the watch itself writes, and colours no repository red", () => {
  const list = join([{ shop: [{ days: 45, name: "a\n::error::`x`" }], ok: [] }, { "../x": [{ days: 3, name: "y" }], odd: [{ days: 4, name: "y" }, { days: 3 }, null] }, null], "o", "now");
  assert.equal(list.looked, 3);
  assert.deepEqual(Object.keys(list.repos), ["o/shop"]);
  assert.ok(list.repos["o/shop"][0].startsWith(`${TITLE}"a ::error:: x" passes today and fails with the clock ${DAYS[1]} days ahead.`), list.repos["o/shop"][0]);
  assert.deepEqual(counted(list.repos["o/shop"]), []);
});

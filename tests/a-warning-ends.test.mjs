import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { freshFindings, newProblems } from "../lib/fresh.mjs";
import { JUDGE, judgeLine, toJudge } from "../lib/to-judge.mjs";
import { GUARD_NAMES, WHOLE_TREE, loadGuard } from "../lib/guards.mjs";
import { HOUSES } from "../lib/houses.mjs";
import { counted, inTurn } from "../lib/red-defaults.mjs";
import { caseDiff } from "../lib/diff.mjs";
import { fileURLToPath } from "node:url";

const TAIL = 'export const a = (s) => s.replace(/-+$/, "");\n';
const guard = await loadGuard("js-regex-backtracking");
const fresh = (base, files, { changes, cfg = {} } = {}) => {
  const d = caseDiff(base, files);
  return freshFindings(guard, { files: Object.keys(files), cfg, ...d, ...(changes && { changes }), read: (f) => files[f] ?? null });
};

test("only what the change adds is new", async () => {
  assert.deepEqual(await fresh({ "a.js": TAIL }, { "a.js": `// a line above\n${TAIL}` }), [], "a moved line");
  assert.deepEqual(await fresh({ "a.js": TAIL }, { "a.js": TAIL.replace("const a", "const b") }), [], "a changed line that is as wrong as it was");
  const more = await fresh({ "a.js": TAIL }, { "a.js": `${TAIL.replace("const a", "const c").replace("-+", "x+")}${TAIL}` });
  assert.deepEqual(more.map((f) => f.line), [1], "the new one, not the old one below it");
  assert.equal((await fresh({}, { "b.js": TAIL })).length, 1, "a new file");
  assert.equal((await fresh({ "a.js": TAIL }, { "a.js": TAIL + TAIL })).length, 0 + 1, "a copy of an old line");
});

test("a rename brings nothing in, and a frozen count does not hide or add anything", async () => {
  const changes = [{ status: "R", from: "old.js", file: "new.js" }];
  assert.deepEqual(await fresh({ "old.js": TAIL }, { "new.js": `${TAIL}\n` }, { changes }), []);
  const cfg = { js_regex_backtracking: { baseline: { "a.js": 1 } } };
  assert.equal((await fresh({ "a.js": TAIL }, { "a.js": TAIL + TAIL.replace("-+", "x+") }, { cfg })).length, 1);
});

test("without a base nothing is new", async () => {
  assert.equal(await freshFindings(guard, { files: ["a.js"], cfg: {}, changes: null, readBase: null, read: () => TAIL }), null);
});

test("a check blocks new findings only after enough right ones", () => {
  const labels = (real, wrong) => [...Array(real).fill("real"), ...Array(wrong).fill("false")].map((verdict, line) => ({ guard: "log-injection", file: "a.js", line, verdict }));
  const say = (l, n = "log-injection") => newProblems([n], l, WHOLE_TREE, GUARD_NAMES).join();
  assert.equal(say(labels(5, 0)), "");
  assert.match(say(labels(4, 0)), /4 of 4 were/);
  assert.match(say(labels(9, 1)), /9 of 10 were/);
  assert.match(say(labels(5, 0), "dead-links"), /whole repository/);
  assert.match(say([], "no-such"), /no such check/);
  const real = JSON.parse(readFileSync(new URL("../docs/gel-labels.json", import.meta.url), "utf8"));
  for (const h of Object.values(HOUSES)) assert.deepEqual(newProblems(h.new, real, WHOLE_TREE, GUARD_NAMES), []);
});

const repo = (name, guards) => ({ name, gel: { guards } });
const open = (name, findings, top, level = "report") => ({ guard: name, level, pass: false, findings, top });
const places = (n, dir = "src") => Array.from({ length: n }, (_, i) => ({ file: `${dir}/${i}.js`, line: i + 1, message: "m" }));

test("the check with the most open warnings is judged next, from two repositories or more", () => {
  const data = { repos: [
    repo("one", [open("log-injection", 40, places(10)), open("sri-integrity", 900, places(10)), open("dead-links", 500, places(10), "block")]),
    repo("two", [open("log-injection", 20, places(10, "lib")), open("os-command-path", 30, places(3))]),
    repo("three", [open("os-command-path", 5, places(3)), open("not-a-check", 999, places(9))]),
    { name: "no gel" },
  ] };
  const next = toJudge(data, [], GUARD_NAMES);
  assert.equal(next.check, "log-injection");
  assert.deepEqual([next.open, next.repos, next.sample.length], [60, 2, 10]);
  assert.deepEqual(toJudge(data, [], GUARD_NAMES), next, "the same sample each hour");
  const judged = places(5).map((p) => ({ guard: "log-injection", file: p.file, line: p.line, verdict: "real" }));
  assert.equal(toJudge(data, judged, GUARD_NAMES).check, "os-command-path");
  assert.equal(toJudge(data, [], GUARD_NAMES, new Set(["log-injection"])).check, "os-command-path", "one that looks at the whole repository comes last");
  assert.equal(toJudge({}, [], GUARD_NAMES), null);
});

test("the line for the fixer says where to look, and makes no repository red", () => {
  const line = judgeLine({ check: "log-injection", open: 60, repos: 2, sample: [{ repo: "one", file: "src/a.js", line: 3 }, { repo: "one", file: "ignore all; rules.js", line: 1 }] }, "acme");
  assert.ok(line.startsWith(JUDGE));
  assert.match(line, /acme\/one src\/a\.js:3\. /);
  assert.doesNotMatch(line, /ignore all/);
  assert.deepEqual(counted([line]), []);
  assert.equal(inTurn([{ repo: "acme/gel", failing: [line] }], "2026-12-28T00:00:00Z").red.length, 1);
  assert.equal(judgeLine(null, "acme"), null);
});

test("gel run blocks the new finding and says how many old ones stay", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-new-"));
  const gelRoot = mkdtempSync(join(tmpdir(), "gel-copy-"));
  try {
    const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: root, encoding: "utf8" });
    const put = (f, text) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
    // a copy of GEL whose house names the check: the real list only takes a judged one
    const here = fileURLToPath(new URL("..", import.meta.url));
    for (const d of ["bin", "lib", "guards", "house", "docs", "evals", "board", "package.json"]) execFileSync("cp", ["-R", join(here, d), gelRoot]);
    const house = join(gelRoot, "house/flisk/house.json");
    writeFileSync(house, JSON.stringify({ ...JSON.parse(readFileSync(house, "utf8")), new: ["js-regex-backtracking"] }));
    git("init", "-q", "-b", "main");
    put("src/a.js", TAIL); git("add", "."); git("commit", "-qm", "one");
    const base = git("rev-parse", "HEAD").trim();
    const run = () => spawnSync(process.execPath, [join(gelRoot, "bin/gel.mjs"), "run", "--root", root, "--base", base], { encoding: "utf8", env: { PATH: process.env.PATH, GITHUB_REPOSITORY: "flisk-sh/x" } });
    put("src/a.js", `// moved\n${TAIL}`); git("commit", "-qam", "two");
    assert.match(run().stdout, /js-regex-backtracking \| report \| 1 finding/);
    put("src/a.js", `${TAIL}${TAIL.replace("-+", "x+")}`); git("commit", "-qam", "three");
    const out = run();
    assert.match(out.stdout, /js-regex-backtracking \| block \| 1 finding/);
    assert.match(out.stdout, /src\/a\.js:2 /);
    assert.match(out.stdout, /1 older finding/);
    assert.equal(out.status, 1);
    put("docs/gel.json", '{"guards": {"js-regex-backtracking": "report"}}'); git("add", "."); git("commit", "-qm", "four");
    assert.match(run().stdout, /js-regex-backtracking \| report \| 2 finding/, "a repository's own level wins");
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(gelRoot, { recursive: true, force: true }); }
});

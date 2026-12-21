// GEL's own endowment, counted from GitHub. No network: fetch is a stand-in and the git remote is a folder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { measureGel, parseRecord, recordPath, usesGelText } from "../lib/endowment-github.mjs";

const NOW = Date.parse("2026-12-21T06:00:00Z");
const daysAgo = (n) => new Date(NOW - n * 86400000).toISOString();
const USES = "jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@0123456789012345678901234567890123456789\n";
const OURS = { id: 1, name: "flisk-sh/analytics" };
const WF = ".github/workflows/gel.yml";

// repos: {id, name, gelJson, workflow, private, fork, indexed (the search names it), indexedPath, gone}
// Self-contained: its source is also loaded into child processes, which have no other way to get a stand-in fetch.
function fakeGitHub(repos, { fail, total, incomplete, calls = [] } = {}) {
  const wf = ".github/workflows/gel.yml";
  const text = "jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@0123456789012345678901234567890123456789\n";
  const answer = (status, body) => ({ ok: status === 200, status, json: async () => body });
  const info = (r) => ({ id: r.id, full_name: r.name, private: !!r.private, fork: !!r.fork });
  return async (url) => {
    const u = new URL(url);
    calls.push(u.pathname + u.search);
    const failed = fail?.(u);
    if (failed) return answer(failed, { message: "API rate limit exceeded" });
    if (u.pathname === "/search/code") {
      const items = repos.filter((r) => r.indexed !== false && !r.gone).map((r) => ({ path: r.indexedPath ?? wf, repository: info(r) }));
      const page = Number(u.searchParams.get("page"));
      return answer(200, { total_count: total ?? items.length, incomplete_results: !!incomplete, items: items.slice((page - 1) * 100, page * 100) });
    }
    const m = /^\/repos\/([^/]+\/[^/]+)(?:\/contents\/(.*))?$/.exec(u.pathname);
    const r = repos.find((x) => !x.gone && x.name === m?.[1]);
    if (!r) return answer(404, { message: "Not Found" });
    if (m[2] === undefined) return answer(200, info(r));
    if (m[2] === "docs/gel.json") return r.gelJson ? answer(200, { type: "file", content: "e30=" }) : answer(404, {});
    if (m[2] === ".github/workflows") return r.workflow === null ? answer(404, {}) : answer(200, [{ type: "file", path: wf }]);
    if (m[2] === wf && r.workflow !== null) return answer(200, { type: "file", content: Buffer.from(r.workflow ?? text).toString("base64") });
    return answer(404, {});
  };
}

const count = (repos, extra = {}, opts) => measureGel({ token: "t", now: NOW, fetchImpl: fakeGitHub(repos, opts), pause: async () => {}, ...extra });

test("a line that uses GEL counts, a line that only names it does not", () => {
  assert.ok(usesGelText(USES));
  assert.ok(usesGelText("    - uses: flisk-sh/gel@v1\n"));
  assert.ok(usesGelText("        with:\n          repository: flisk-sh/gel\n"));
  assert.ok(!usesGelText("# uses: flisk-sh/gel@v1\n"));
  assert.ok(!usesGelText("run: echo flisk-sh/gel\n"));
  assert.ok(!usesGelText("    - uses: flisk-sh/gelato@v1\n"));
});

test("visitors and endowed count public outside repos that use GEL", async () => {
  const { entry, record } = await count([
    OURS,
    { id: 2, name: "Odykyi/mine", gelJson: true },
    { id: 3, name: "a/with", gelJson: true },
    { id: 4, name: "a/without" },
    { id: 5, name: "a/private", gelJson: true, private: true },
    { id: 6, name: "a/fork", gelJson: true, fork: true },
    { id: 7, name: "a/comment", gelJson: true, workflow: "# we tried flisk-sh/gel\n" },
    { id: 8, name: "a/moved-file", gelJson: true, indexedPath: ".github/workflows/old.yml" },
  ]);
  assert.deepEqual([entry.visitors, entry.endowed, entry.owned_aged, entry.kept], [3, 2, 0, 0]);
  assert.equal(entry.event, "owned");
  assert.deepEqual(record.repos.map((r) => [r.name, r.firstOwned]), [["a/with", daysAgo(0)], ["a/moved-file", daysAgo(0)]]);
});

test("kept counts the aged repos of the record that still use GEL and still have the file", async () => {
  const old = (id, name, days = 40) => ({ id, name, firstOwned: daysAgo(days) });
  const record = { repos: [old(2, "a/kept"), old(3, "a/removed-file"), old(4, "a/deleted"), old(5, "a/dropped-gel"), old(6, "a/not-indexed"), old(7, "flisk-sh/adopted"), old(8, "a/young", 27)] };
  const r = await count([
    OURS,
    { id: 2, name: "a/kept", gelJson: true },
    { id: 3, name: "a/removed-file" },
    { id: 5, name: "a/dropped-gel", gelJson: true, indexed: false, workflow: null },
    { id: 6, name: "a/not-indexed", gelJson: true, indexed: false },
    { id: 7, name: "flisk-sh/adopted", gelJson: true },
    { id: 8, name: "a/young", gelJson: true },
  ], { record });
  assert.deepEqual([r.entry.owned_aged, r.entry.kept], [5, 2]);
  // a date never moves, and a repo that is now ours leaves the record
  assert.equal(r.record.repos.find((x) => x.id === 2).firstOwned, daysAgo(40));
  assert.deepEqual(r.record.repos.map((x) => x.id), [2, 3, 4, 5, 6, 8]);
});

test("no outside repo is an honest zero", async () => {
  const { entry } = await count([OURS]);
  assert.deepEqual([entry.visitors, entry.endowed, entry.owned_aged, entry.kept], [0, 0, 0, 0]);
});

test("a request that fails or cannot be trusted throws, so no zero is written", async () => {
  const repos = [OURS, { id: 3, name: "a/with", gelJson: true }];
  await assert.rejects(count(repos, {}, { fail: (u) => u.pathname === "/search/code" && 403 }), /answered 403.*rate limit/);
  await assert.rejects(count(repos, {}, { fail: (u) => u.pathname.endsWith("docs/gel.json") && 429 }), /answered 429/);
  await assert.rejects(count(repos, {}, { fail: (u) => u.pathname.endsWith("gel.yml") && 500 }), /answered 500/);
  await assert.rejects(count(repos, {}, { incomplete: true }), /incomplete/);
  await assert.rejects(count(repos, {}, { total: 1001 }), /only 1000/);
  await assert.rejects(count([]), /not working/);
  // a token that can only search its own repo would otherwise report no outside users
  await assert.rejects(count([{ id: 9, name: "flisk-sh/gel" }]), /not working/);
  await assert.rejects(count(repos, { token: "" }), /GITHUB_TOKEN/);
});

// GitHub answered 429 "try again in 30.8s" to the first search of the first real run
test("a rate limit that names its wait is waited out, a bounded number of times", async () => {
  const limited = (times, message) => {
    const real = fakeGitHub([OURS, { id: 3, name: "a/with", gelJson: true }]);
    let left = times;
    return async (url) => (left-- > 0 ? { ok: false, status: 429, json: async () => ({ message }) } : real(url));
  };
  const run = (fetchImpl, pauses) => measureGel({ token: "t", now: NOW, fetchImpl, pause: async (ms) => pauses.push(ms) });

  const pauses = [];
  assert.equal((await run(limited(1, "try again in 30.816601103s"), pauses)).entry.endowed, 1);
  assert.deepEqual(pauses, [32000]);

  const many = [];
  await assert.rejects(run(limited(99, "try again in 5s"), many), /answered 429/);
  assert.equal(many.length, 4);

  // the second real run was told 170s
  const long = [];
  assert.equal((await run(limited(1, "try again in 170.623571699s"), long)).entry.endowed, 1);
  assert.deepEqual(long, [172000]);

  const none = [];
  await assert.rejects(run(limited(1, "try again in 3600s"), none), /answered 429/);
  assert.deepEqual(none, []);
});

test("the search is read page by page, with a pause between pages", async () => {
  const pauses = [], calls = [];
  const many = Array.from({ length: 101 }, (_, n) => ({ id: n + 100, name: `flisk-sh/r${n}` }));
  const { entry } = await count([...many, { id: 3, name: "a/last", gelJson: true }], { pause: async (ms) => pauses.push(ms) }, { calls });
  assert.equal(entry.visitors, 1);
  assert.equal(calls.filter((c) => c.startsWith("/search/code")).length, 2);
  assert.equal(pauses.length, 1);
});

test("a broken record throws instead of resetting the dates", () => {
  assert.deepEqual(parseRecord(null), { repos: [] });
  for (const bad of ["", "not json", "{}", '{"repos":[{"id":1,"name":"a/b"}]}', '{"repos":[{"id":1,"name":"../x","firstOwned":"2026-01-01"}]}']) assert.throws(() => parseRecord(bad), /record/, bad);
  assert.equal(recordPath("./docs/endowment.json"), "docs/endowment-seen.json");
});

const here = import.meta.dirname;
const gel = join(here, "..", "bin", "gel.mjs");
const script = join(here, "..", "scripts", "endowment-github.mjs");

test("measure, publish and keep the record, the way the weekly workflow runs them", (t) => {
  const root = mkdtempSync(join(tmpdir(), "endow-gh-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const origin = join(root, "origin.git"), stub = join(root, "stub.mjs"), world = join(root, "world.json");
  writeFileSync(stub, `import { readFileSync } from "node:fs";\nconst fake = ${fakeGitHub};\nconst w = JSON.parse(readFileSync(${JSON.stringify(world)}, "utf8"));\nglobalThis.fetch = fake(w.repos, { fail: w.fail ? () => w.fail : undefined });\n`);
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GITHUB_TOKEN: "t", NODE_OPTIONS: `--import ${pathToFileURL(stub)}` };
  const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env, stdio: ["pipe", "pipe", "pipe"] });
  const run = (d, ...a) => spawnSync(process.execPath, a, { cwd: d, encoding: "utf8", env });
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]);
  const seed = join(root, "seed");
  git(root, "clone", "-q", origin, seed);
  mkdirSync(join(seed, "docs"), { recursive: true });
  writeFileSync(join(seed, "docs", "gel.json"), JSON.stringify({ endowment: { owned: "their own config file", given_at: "first run, before signup", measure: `"${process.execPath}" "${script}"` } }));
  git(seed, "add", "-A"); git(seed, "commit", "-qm", "init"); git(seed, "push", "-q", "origin", "HEAD:main");
  let n = 0;
  // a fresh shallow checkout per run, as on a runner
  const checkout = (repos, fail) => {
    writeFileSync(world, JSON.stringify({ repos, fail }));
    const d = join(root, `run${++n}`);
    git(root, "clone", "-q", "--depth", "1", pathToFileURL(origin).href, d);
    return d;
  };
  const branch = (path) => JSON.parse(git(origin, "show", `endowment:${path}`));
  const repos = [OURS, { id: 3, name: "a/with", gelJson: true }];

  const first = checkout(repos);
  const measured = run(first, gel, "endowment", "--measure", "--publish");
  assert.equal(measured.status, 0, measured.stderr + measured.stdout);
  assert.equal(run(first, script, "--publish-record").status, 0);
  assert.deepEqual([branch("docs/endowment.json").entries[0].endowed, branch("docs/endowment-seen.json").repos[0].name], [1, "a/with"]);
  assert.equal(git(origin, "show", "endowment:history.jsonl").trim().split("\n").length, 1, "the record commit keeps the history");

  // the record is made old, then two runs publish a result and never push the record: the dates still hold
  const seen = git(origin, "show", "endowment:docs/endowment-seen.json").replace(/"firstOwned": "[^"]+"/, '"firstOwned": "2026-01-01T00:00:00.000Z"');
  writeFileSync(join(first, "docs", "endowment-seen.json"), seen);
  assert.equal(run(first, script, "--publish-record").status, 0);
  for (let i = 0; i < 2; i++) {
    const r = run(checkout(repos), gel, "endowment", "--measure", "--publish");
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.deepEqual([branch("docs/endowment.json").entries[0].owned_aged, branch("docs/endowment.json").entries[0].kept], [1, 1]);
  }

  // a rate limit: the run fails, and neither the result nor the record changes
  const before = git(origin, "rev-parse", "endowment");
  const limited = checkout(repos, 403);
  assert.equal(run(limited, gel, "endowment", "--measure", "--publish").status, 1);
  const kept = run(limited, script, "--publish-record");
  assert.match(kept.stdout, /no record to publish/);
  assert.equal(git(origin, "rev-parse", "endowment"), before);

  // a remote that cannot be read is not "no record"
  const offline = checkout(repos);
  git(offline, "remote", "set-url", "origin", join(root, "nowhere.git"));
  assert.equal(run(offline, script).status, 1);
});

test("the weekly workflow measures, publishes, then keeps the record, with no secret but its own token", () => {
  const w = readFileSync(join(here, "..", ".github", "workflows", "endowment-measure.yml"), "utf8");
  assert.ok(w.indexOf("endowment --measure --publish") < w.indexOf("endowment-github.mjs --publish-record"));
  assert.match(w, /cron: "\d+ \d+ \* \* 1"/);
  assert.match(w, /GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
  assert.ok(!/secrets\./.test(w));
});

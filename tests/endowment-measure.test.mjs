// `gel endowment --measure --publish` is what the scheduled workflow runs: the source comes from docs/gel.json, and a
// run that measured nothing must publish nothing.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, utimesSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { GUARD_NAMES } from "../lib/guards.mjs";

const made = []; // temp folders, removed when the file is done
after(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "endow-m-")); made.push(dir); return dir; };
const gel = join(import.meta.dirname, "..", "bin", "gel.mjs");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
delete env.GEL_ENDOWMENT_TOKEN; delete env.GITHUB_RUN_ID;
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", env });
const gelRun = (args, extra = {}) => spawnSync(process.execPath, [gel, ...args], { encoding: "utf8", env: { ...env, ...extra } });
const OWN = { owned: "a list of their own", given_at: "first run, before signup" };
const doc = (entry) => JSON.stringify({ measuredAt: "2026-01-01T00:00:00Z", entries: [{ event: "owned", days: 30, visitors: 100, endowed: 50, ...entry }] });

// a repo with a bare origin that opted in; `files` are committed with it
function repo(endowment, files = {}) {
  const root = temp();
  const origin = join(root, "origin.git"), d = join(root, "work");
  execFileSync("git", ["init", "-q", "--bare", origin]);
  execFileSync("git", ["clone", "-q", origin, d], { stdio: "ignore" });
  mkdirSync(join(d, "docs"), { recursive: true });
  writeFileSync(join(d, "docs", "gel.json"), JSON.stringify({ mode: "block", guards: { ...Object.fromEntries(GUARD_NAMES.map((g) => [g, "off"])), endowment: "block" }, endowment: endowment && { ...OWN, ...endowment } }));
  for (const [f, text] of Object.entries(files)) writeFileSync(join(d, f), text);
  git(d, "add", "-A"); git(d, "commit", "-qm", "init"); git(d, "push", "-q", "origin", "HEAD");
  return d;
}
const branchExists = (d) => git(d, "ls-remote", "--heads", "origin", "endowment") !== "";
const published = (d) => JSON.parse(git(d, "show", "origin/endowment:docs/endowment.json"));
const measure = (d, ...more) => gelRun(["endowment", "--root", d, "--measure", "--publish", ...more]);

// a measure command: a small script in the repo, run as `node m.mjs`
const script = (body) => ({ "m.mjs": `import { writeFileSync } from "node:fs";\nconst out = (j) => writeFileSync("docs/endowment.json", JSON.stringify(j));\n${body}\n` });

test("--measure runs endowment.measure, publishes what it wrote, and the guard reads it", () => {
  const d = repo({ measure: "node m.mjs", url: "https://unused.invalid/api/endowment", kept_after_days: 14 }, script(`
    console.log("counting");
    out({ entries: [{ event: "Owned\\n::error::x", visitors: 100, endowed: 50, owned_aged: 40, kept: 30, source: "a\\u001b[31mb\\n::error::x" + process.env.GEL_KEPT_AFTER_DAYS }] });`));
  assert.equal(gelRun(["run", "--root", d]).status, 1, "no measurement yet");
  const r = measure(d, "--json");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).ok, true, "what the command prints does not mix into the answer");
  assert.match(r.stderr, /counting/);
  const p = published(d);
  assert.equal(p.entries[0].event, "owned-error-x");
  assert.equal(p.entries[0].source, "a [31mb ::error::x14", "text from the command is one printable line, and it got GEL_KEPT_AFTER_DAYS");
  assert.ok(Date.now() - Date.parse(p.measuredAt) < 60000, "measuredAt is stamped by gel");
  assert.equal(git(d, "show", "origin/endowment:history.jsonl").trim().split("\n").length, 1);
  git(d, "clean", "-qfd");
  assert.equal(gelRun(["run", "--root", d]).status, 0, "only the branch has the result");
});

test("a measure command can call this gel through GEL_BIN, with the product's own counts", () => {
  const d = repo({ measure: `echo '{"visitors":100,"endowed":50}' > answer.json && "${process.execPath}" "$GEL_BIN" endowment --file answer.json --owned-aged 40 --kept 30 --write docs/endowment.json` });
  const r = measure(d);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([published(d).entries[0].owned_aged, published(d).entries[0].kept], [40, 30]);
});

test("a measure that writes no new result publishes nothing, and leaves the committed file as it was", () => {
  for (const command of ["true", "false", "exit 3"]) {
    const d = repo({ measure: command }, { "docs/endowment.json": doc() });
    const file = join(d, "docs", "endowment.json");
    const time = new Date("2026-02-02T00:00:00Z");
    utimesSync(file, time, time);
    const r = measure(d);
    assert.equal(r.status, 1, command);
    assert.match(r.stderr, /did not write docs\/endowment\.json/, command);
    assert.equal(branchExists(d), false, command);
    assert.equal(readFileSync(file, "utf8"), doc());
    assert.equal(statSync(file).mtimeMs, time.getTime());
  }
});

test("a measure that writes the same text again did measure", () => {
  const d = repo({ measure: "cp saved.json docs/endowment.json" }, { "docs/endowment.json": doc(), "saved.json": doc() });
  const r = measure(d);
  assert.equal(r.status, 0, r.stderr);
  assert.notEqual(published(d).measuredAt, "2026-01-01T00:00:00Z");
});

test("a measure that writes junk or impossible numbers publishes nothing", () => {
  for (const text of ["nope", "{}", '{"entries":[]}', '{"entries":[null]}', '{"entries":[{"visitors":5,"endowed":9}]}', '{"entries":[{"visitors":50,"endowed":9,"kept":1}]}']) {
    const d = repo({ measure: "cp saved.json docs/endowment.json" }, { "saved.json": text });
    assert.equal(measure(d).status, 1, text);
    assert.equal(branchExists(d), false, text);
  }
});

test("a measure that exits 1 after writing is published, and the run is red", () => {
  const d = repo({ measure: "node m.mjs" }, script(`out({ entries: [{ visitors: 100, endowed: 50 }] }); process.exit(1);`));
  const r = measure(d);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /endowment\.measure exited 1/);
  assert.equal(published(d).entries[0].endowed, 50);
});

test("--measure reads endowment.url with the key of GEL_ENDOWMENT_TOKEN when there is no measure command", async (t) => {
  let endowed = 50;
  const server = createServer((q, res) => {
    if (q.headers.authorization !== "Bearer k") { res.writeHead(401).end(); return; }
    res.end(JSON.stringify({ site: "s", event: "owned", days: 30, visitors: 100, endowed }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const d = repo({ url: `http://127.0.0.1:${server.address().port}/api/endowment?site=s&event=owned&days=30` });
  // not spawnSync: the stand-in site lives in this process and has to answer while gel runs
  const run = (extra) => new Promise((done) => {
    const c = spawn(process.execPath, [gel, "endowment", "--root", d, "--measure", "--publish"], { env: { ...env, ...extra } });
    let out = ""; c.stdout.on("data", (x) => (out += x)); c.stderr.on("data", (x) => (out += x));
    c.on("close", (status) => done({ status, out }));
  });
  const refused = await run({});
  assert.equal(refused.status, 1);
  assert.match(refused.out, /set GEL_ENDOWMENT_TOKEN/);
  assert.equal(branchExists(d), false);
  const ok = await run({ GEL_ENDOWMENT_TOKEN: "k" });
  assert.equal(ok.status, 0, ok.out);
  assert.equal(published(d).entries[0].endowed, 50);
  assert.doesNotMatch(git(d, "show", "origin/endowment:docs/endowment.json"), /Bearer|"k"/);
  // a missed minimum is published, and the run is red
  endowed = 2;
  assert.equal((await run({ GEL_ENDOWMENT_TOKEN: "k" })).status, 1);
  assert.equal(published(d).entries[0].endowed, 2);
  assert.equal(git(d, "show", "origin/endowment:history.jsonl").trim().split("\n").length, 2);
});

test("--measure needs a source in docs/gel.json and takes none from the command line", () => {
  const none = repo({});
  assert.equal(measure(none).status, 2);
  assert.match(measure(none).stdout, /no "endowment\.url" or "endowment\.measure"/);
  assert.equal(measure(repo(null)).status, 2);
  const d = repo({ measure: "true" });
  for (const flags of [["--url", "https://x.example"], ["--file", "a.json"], ["--write", "a.json"], ["--owned-aged", "1", "--kept", "1"]]) {
    assert.equal(measure(d, ...flags).status, 2, flags.join(" "));
  }
});

test("the workflow runs --measure --publish, with the secret on that step only and pinned actions", () => {
  const wf = readFileSync(new URL("../.github/workflows/endowment.yml", import.meta.url), "utf8");
  assert.match(wf, /workflow_call:/);
  for (const input of ["gel_ref", "setup", "timeout"]) assert.match(wf, new RegExp(`^      ${input}:$`, "m"));
  assert.match(wf, /measure_secret:\n[\s\S]*?required: false/);
  assert.equal(wf.split("\n").filter((l) => l.includes("secrets.measure_secret")).length, 1);
  const step = wf.slice(wf.indexOf("- name: Measure and publish"));
  assert.match(step, /GEL_ENDOWMENT_TOKEN: \$\{\{ secrets\.measure_secret \}\}/);
  assert.match(step, /run: node \.gel-engine\/bin\/gel\.mjs endowment --measure --publish$/m);
  assert.match(wf, /permissions:\n      contents: write/);
  for (const [, ref] of wf.matchAll(/uses: \S+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
});

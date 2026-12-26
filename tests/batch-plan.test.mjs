// scripts/batch.mjs plans every producer for a repo on one branch (docs/batch-branch.md). These are its pure parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { titlesRe, madeBy, pickProducers, inTurn, overlay, planRepo, finalFiles, sameFiles, prTitle, prBody, allGelOnly, carries, BRANCH } from "../lib/batch/plan.mjs";
import { PRODUCERS } from "../lib/batch/index.mjs";
import ciTrim, { trim, TITLE } from "../lib/batch/ci-trim.mjs";
import pin, { gateVerdict, sharedCopies } from "../lib/batch/pin.mjs";
import { copyOf } from "../lib/shared-files.mjs";
import { ORG_JOBS } from "../lib/merge-green.mjs";

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const P = (name, over = {}) => ({ name, title: `chore(gel): ${name}`, gelOnly: true, due: () => true, plan: () => ({ skip: "x" }), ...over });

test("the branch is one the merge job merges", () => assert.ok(ORG_JOBS.includes(BRANCH)));

test("every producer has the interface", () => {
  for (const p of PRODUCERS) {
    assert.equal(typeof p.name, "string");
    assert.ok(typeof p.title === "string" || p.title instanceof RegExp, p.name);
    assert.equal(typeof p.gelOnly, "boolean", p.name);
    assert.equal(typeof p.due, "function", p.name);
    assert.equal(typeof p.plan, "function", p.name);
  }
  assert.deepEqual(PRODUCERS.map((p) => p.name), ["pin", "ci-trim", "deploy-event", "safe-deploy", "deploy-workflow", "codeowners", "mcp-probe", "bench-refresh", "dependabot-alerts", "icons", "shared-pages", "site-chrome", "third-party-hosts", "sitemap", "every-site", "principles", "service-jwt", "template-tags", "install-deps"]);
  assert.equal(pin.gelOnly, true);
  assert.equal(ciTrim.gelOnly, false);
});

test("one RegExp matches every producer's headline and nothing else", () => {
  const re = titlesRe(PRODUCERS);
  assert.ok(re.test("chore(gel): bump pin to 6fbcb34"));
  assert.ok(re.test(TITLE));
  assert.ok(!re.test("fix: a hand commit"));
  assert.ok(!re.test(`${TITLE} and more`));
  assert.ok(!re.test("chore(gel): bump pin to 6fbcb34 extra"));
  // a string title with RegExp characters is matched literally
  assert.ok(titlesRe([P("a", { title: "x (y)" })]).test("x (y)"));
  assert.ok(!titlesRe([P("a", { title: "x (y)" })]).test("x y"));
});

test("a producer that is not due runs only where the branch already holds its commit", () => {
  const daily = P("daily", { due: () => false });
  const always = P("always");
  assert.deepEqual(pickProducers([always, daily]).map((p) => p.name), ["always"]);
  assert.deepEqual(pickProducers([always, daily], { headlines: ["chore(gel): daily"] }).map((p) => p.name), ["always", "daily"]);
  // GEL_BATCH_SKIP wins over everything; --only-producer runs one even when it is not due
  assert.deepEqual(pickProducers([always, daily], { skip: ["always"], headlines: ["chore(gel): daily"] }).map((p) => p.name), ["daily"]);
  assert.deepEqual(pickProducers([always, daily], { onlyNames: ["daily"] }).map((p) => p.name), ["daily"]);
  // the branch is rebuilt whole, so a limited run also plans what the open branch carries, unless it left the batch
  assert.deepEqual(pickProducers([always, daily], { onlyNames: ["daily"], headlines: ["chore(gel): always"] }).map((p) => p.name), ["always", "daily"]);
  assert.deepEqual(pickProducers([always, daily], { onlyNames: ["daily"], headlines: ["chore(gel): always"], skip: ["always"] }).map((p) => p.name), ["daily"]);
});

test("ci-trim is due in the run between 06:00 and 12:00 UTC, the pin every run", () => {
  assert.equal(ciTrim.due(new Date("2026-12-22T06:29:00Z")), true);
  assert.equal(ciTrim.due(new Date("2026-12-22T12:29:00Z")), false);
  assert.equal(pin.due(new Date("2026-12-22T00:29:00Z")), true);
});

test("a later producer plans on top of the files an earlier one planned", async () => {
  const base = { "a.yml": "v0\n" };
  const first = P("first", { plan: ({ read }) => ({ files: [{ path: "a.yml", content: read("a.yml").replace("v0", "v1") }], body: "one" }) });
  const second = P("second", { gelOnly: false, plan: ({ read }) => ({ files: [{ path: "a.yml", content: `${read("a.yml")}concurrency\n` }, { path: "b.yml", content: "new\n" }], body: "two" }) });
  const { planned, skipped, failed } = await planRepo([first, second], { read: (p) => base[p] ?? null });
  assert.deepEqual(failed, []);
  assert.deepEqual(skipped, []);
  assert.deepEqual(planned.map((p) => p.title), ["chore(gel): first", "chore(gel): second"]);
  const final = finalFiles(planned);
  assert.equal(final.get("a.yml"), "v1\nconcurrency\n");
  assert.equal(final.get("b.yml"), "new\n");
  assert.equal(allGelOnly(planned), false);
});

test("a producer that throws or has nothing leaves the others in the batch", async () => {
  const boom = P("boom", { plan: () => { throw new Error("HTTP 502\nmore"); } });
  const same = P("same", { plan: () => ({ files: [{ path: "a", content: "x" }] }) });
  const ok = P("ok", { plan: () => ({ files: [{ path: "b", content: "y" }], label: "ok 1" }) });
  const { planned, skipped, failed } = await planRepo([boom, same, ok], { read: (p) => (p === "a" ? "x" : null) });
  assert.deepEqual(failed, [{ name: "boom", error: "HTTP 502" }]);
  assert.deepEqual(skipped, [{ name: "same", why: "nothing to change" }]);
  assert.deepEqual(planned.map((p) => p.label), ["ok 1"]);
  assert.equal(allGelOnly(planned), true);
});

test("a RegExp title needs the plan to say the commit's headline", async () => {
  await assert.rejects(planRepo([P("r", { title: /^x \d+$/, plan: () => ({ files: [{ path: "a", content: "1" }] }) })], { read: () => null }));
  const { planned } = await planRepo([P("r", { title: /^x \d+$/, plan: () => ({ files: [{ path: "a", content: "1" }], title: "x 1" }) })], { read: () => null });
  assert.ok(madeBy(planned[0].producer, planned[0].title));
});

test("the plan gets the producer's own state from setup", async () => {
  const p = P("s", { plan: ({ state }) => ({ files: [{ path: "a", content: state.v }] }) });
  const { planned } = await planRepo([p], { read: () => null, states: new Map([["s", { v: "42" }]]) });
  assert.equal(planned[0].files[0].content, "42");
});

test("the branch is force-pushed only when its files differ from the plan", () => {
  const final = new Map([["a", "1"], ["b", "2"]]);
  const on = { a: "1", b: "2" };
  assert.equal(sameFiles(final, ["a", "b"], (p) => on[p]), true);
  assert.equal(sameFiles(final, null, (p) => on[p]), false, "no branch");
  assert.equal(sameFiles(final, ["a"], (p) => on[p]), false, "a file missing");
  assert.equal(sameFiles(final, ["a", "b", "c"], (p) => on[p]), false, "a file a producer no longer plans");
  assert.equal(sameFiles(final, ["a", "b"], (p) => ({ ...on, b: "3" })[p]), false, "a file changed");
});

test("the PR lists every producer and has a section for each", () => {
  const planned = [
    { producer: pin, title: "chore(gel): bump pin to 6fbcb34", label: "pin v1.18.0 (+6fbcb34)", body: "pin body", files: [] },
    { producer: ciTrim, title: TITLE, label: "ci-trim", body: "trim body", files: [] },
  ];
  assert.equal(prTitle(planned), "chore(gel): batched changes (pin v1.18.0 (+6fbcb34), ci-trim)");
  const body = prBody(planned);
  assert.match(body, /## chore\(gel\): bump pin to 6fbcb34\n\npin body/);
  assert.match(body, new RegExp(`## ${escapeRegExp(TITLE)}\\n\\ntrim body`));
  assert.match(body, /waits for every check/);
  assert.match(prBody(planned.slice(0, 1)), /required checks passed/);
});

test("an old job sees whether gel/batch carries its change", () => {
  const c = (m, login = "flisk-gel[bot]") => ({ author: { login }, commit: { message: `${m}\n\nSigned-off-by: x` } });
  assert.equal(carries([c("chore(gel): bump pin to abc1234"), c(TITLE)], /^chore\(gel\): bump pin to [0-9a-f]+$/), true);
  assert.equal(carries([c(TITLE)], /^chore\(gel\): bump pin to [0-9a-f]+$/), false);
  assert.equal(carries([c(TITLE)], TITLE), true);
  assert.equal(carries([], TITLE), false);
});

test("overlay reads planned files first", () => {
  const r = overlay((p) => `base ${p}`, new Map([["a", "planned"]]));
  assert.equal(r("a"), "planned");
  assert.equal(r("b"), "base b");
});

test("ci-trim's plan is lib/ci-trim.mjs on every workflow, required checks read once", () => {
  const wf = "name: t\non:\n  pull_request:\njobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo\n";
  let reads = 0;
  const out = trim([["a.yml", wf], ["b.yml", null]], () => { reads++; return []; });
  assert.deepEqual(out.conc, ["a.yml"]);
  assert.equal(out.files.length, 1);
  assert.match(out.files[0].content, /cancel-in-progress: true/);
  assert.equal(reads, 0, "no shared-CI call, so the required checks are never read");
  assert.equal(ciTrim.plan({ read: () => wf, workflows: () => ["x.yml"], required: () => [], fork: true }).skip, "a fork");
});

test("the pin waits for gel's own checks on the target", () => {
  const r = (name, conclusion, status = "completed", started_at = "2026-12-21T10:00:00Z") => ({ name, conclusion, status, started_at });
  assert.equal(gateVerdict([r("selftest", "success"), r("gel / GEL guards", "success")]), "green");
  assert.equal(gateVerdict([r("selftest", "success")]), "pending");
  assert.equal(gateVerdict([r("selftest", "failure"), r("gel / GEL guards", "success")]), "red (selftest)");
  // the newest run of a name counts
  assert.equal(gateVerdict([r("selftest", "failure", "completed", "2026-12-21T09:00:00Z"), r("selftest", "success"), r("gel / GEL guards", "success")]), "green");
});

test("the pin brings a stale shared copy to the target's source, as Bump GEL pins does (#440)", () => {
  const sharedAt = { "mcp-counter.ts": "export const v = 2;\n" };
  const files = { "src/mcp-counter.ts": copyOf("mcp-counter.ts", "export const v = 1;\n"), "lib/mcp-counter.ts": copyOf("mcp-counter.ts", "export const v = 2;\n"), "other/mcp-counter.ts": "no marker\n" };
  const tree = { tree: Object.keys(files).map((path) => ({ type: "blob", path })) };
  const warned = [];
  const out = sharedCopies({ ...tree, truncated: true }, (p) => files[p] ?? null, sharedAt, (m) => warned.push(m));
  assert.deepEqual(out.map((c) => c.path), ["src/mcp-counter.ts"]);
  assert.equal(out[0].content, copyOf("mcp-counter.ts", "export const v = 2;\n"));
  assert.equal(warned.length, 1);
  assert.deepEqual(sharedCopies(tree, (p) => files[p] ?? null, {}), []);
});

test("a capped run takes the repos in turn, so none waits longer than one round", () => {
  const names = Array.from({ length: 131 }, (_, i) => `r${String(i).padStart(3, "0")}`);
  const seen = new Set();
  for (let run = 0; run < 6; run++) {
    // the last bumped repos come first in `gh repo list`: that order must not matter
    const listed = [...names].sort((a, b) => seen.has(b) - seen.has(a)).map((name) => ({ name }));
    for (const r of inTurn(listed, new Date(Date.UTC(2026, 11, 26, 6 * run, 29)), 25).slice(0, 25)) seen.add(r.name);
  }
  assert.equal(seen.size, names.length);
});

test("every repo is first at some time, also when the cap divides the number of repos", () => {
  const repos = Array.from({ length: 125 }, (_, i) => ({ name: `r${String(i).padStart(3, "0")}` }));
  const first = new Set(repos.map((_, run) => inTurn(repos, new Date(run * 6 * 3600_000), 25)[0].name));
  assert.equal(first.size, repos.length);
});

test("a run without a cap goes by name", () => {
  assert.deepEqual(inTurn([{ name: "b" }, { name: "a" }], new Date(), Infinity).map((r) => r.name), ["a", "b"]);
  assert.deepEqual(inTurn([], new Date(), 25), []);
});

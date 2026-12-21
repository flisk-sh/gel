// The codeowners, deploy-workflow, mcp-probe and bench-refresh producers of the batch branch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planRepo } from "../lib/batch/plan.mjs";
import codeowners, { codeownersFile } from "../lib/batch/codeowners.mjs";
import mcpProbe, { TITLE as PROBE } from "../lib/batch/mcp-probe.mjs";
import benchRefresh from "../lib/batch/bench-refresh.mjs";
import deployWorkflow, { MAX_NEW, refused, TITLE_RE } from "../lib/batch/deploy-workflow.mjs";

const read = (files) => (p) => files[p] ?? null;
const gelJson = JSON.stringify({ mcp_server: { url: "https://x.flisk.si/mcp" } });
const probed = (measuredAt) => JSON.stringify({ url: "https://x.flisk.si/mcp", measuredAt, ok: true }, null, 2) + "\n";
const PATH = "docs/bench/mcp-probe.json";

test("codeowners adds the team, skips a private or non-GEL repo and one where the team has no write access", () => {
  const files = { ".github/workflows/gel.yml": "x" };
  assert.match(codeownersFile(read(files)).content, /\* @flisk-sh\/reviewers/);
  assert.equal(codeownersFile(read({ CODEOWNERS: "* @flisk-sh/reviewers\n" })), null);
  const ctx = { repo: "flisk-sh/x", base: "main", read: read(files), apply: false };
  assert.equal(codeowners.plan(ctx).files[0].path, ".github/CODEOWNERS");
  assert.match(codeowners.plan({ ...ctx, isPrivate: true }).skip, /private/);
  assert.match(codeowners.plan({ ...ctx, read: read({}) }).skip, /GEL/);
  const api = (p) => (p.includes("codeowners/errors") ? { errors: [{ kind: "Unknown owner", message: "Unknown owner @flisk-sh/reviewers" }] } : { object: { sha: "h" }, tree: { sha: "t" } });
  assert.match(codeowners.plan({ ...ctx, apply: true, api, post: () => ({ sha: "c" }) }).skip, /write access/);
});

test("mcp-probe refreshes a stale probe, and keeps the branch's fresh one instead of probing again", async () => {
  const fresh = probed(new Date().toISOString());
  const stale = probed("2020-01-01T00:00:00Z");
  let probes = 0;
  const probeFn = async () => { probes++; return { url: "https://x.flisk.si/mcp", ok: true, measuredAt: new Date().toISOString() }; };
  const ctx = { repo: "flisk-sh/x", read: read({ "docs/gel.json": gelJson, [PATH]: stale }), api: () => [], probeFn };
  assert.equal((await mcpProbe.plan(ctx)).files[0].path, PATH);
  assert.equal(probes, 1);
  assert.equal((await mcpProbe.plan({ ...ctx, kept: () => fresh })).files[0].content, fresh);
  assert.equal(probes, 1, "kept, not measured");
  assert.match((await mcpProbe.plan({ ...ctx, read: read({ "docs/gel.json": gelJson, [PATH]: fresh }) })).skip, /fresh/);
  assert.match((await mcpProbe.plan({ ...ctx, api: () => [{}] })).skip, /fix-mcp-server/);
  assert.match((await mcpProbe.plan({ ...ctx, probeFn: async () => ({ ok: false }) })).skip, /fails/);
});

test("the plan hands a producer the branch's files only when the branch holds its commit", async () => {
  const seen = [];
  const spy = { name: "p", title: PROBE, gelOnly: false, due: () => true, plan: ({ kept }) => { seen.push(kept?.(PATH)); return { skip: "x" }; } };
  await planRepo([spy], { read: () => null, headlines: ["other"], readBranch: () => "b" });
  await planRepo([spy], { read: () => null, headlines: [PROBE], readBranch: () => "b" });
  assert.deepEqual(seen, [undefined, "b"]);
});

test("bench-refresh measures on its days only; in between it carries what the branch holds", async () => {
  const kept = read({ [PATH]: "old\n" });
  const probeFn = async () => ({ new: true });
  const ctx = { repo: "flisk-sh/x", read: read({ "docs/gel.json": gelJson }), state: { usage: async () => null }, probeFn };
  const monday = new Date("2026-12-28T07:00:00Z"), tuesday = new Date("2026-12-29T07:00:00Z");
  assert.equal(benchRefresh.due(monday), true);
  assert.equal(benchRefresh.due(tuesday), false);
  assert.equal((await benchRefresh.plan({ ...ctx, kept, now: tuesday })).files[0].content, "old\n");
  assert.match((await benchRefresh.plan({ ...ctx, kept, now: monday })).files[0].content, /new/);
});

test("deploy-workflow adds a deploy, caps new ones per run, and takes a person's close as a no", async () => {
  const files = { "wrangler.toml": 'name = "x"\nroutes = [{ pattern = "x.flisk.si", custom_domain = true }]\n', "package.json": '{"scripts":{"test":"bun test"}}', "test/a.test.js": "x" };
  const tree = () => ({ tree: Object.keys(files).map((path) => ({ type: "blob", path })) });
  const state = { writers: () => ["a"], trusted: new Set(["a"]), added: 0 };
  const ctx = { repo: "flisk-sh/x", read: read(files), tree, api: () => [], login: "bot", state, answer: async () => "" };
  const out = await deployWorkflow.plan(ctx);
  assert.equal(out.files?.[0].path, ".github/workflows/deploy.yml", out.skip);
  assert.ok(TITLE_RE.test(out.title));
  assert.equal(state.added, 1);
  assert.match((await deployWorkflow.plan({ ...ctx, state: { ...state, added: MAX_NEW } })).skip, /per run/);
  const api = (p) => (p.includes("head=flisk-sh:gel/deploy-workflow&state=closed") ? [{ number: 1, merged_at: null }] : p.endsWith("issues/1") ? { closed_by: { login: "someone" } } : []);
  assert.match((await deployWorkflow.plan({ ...ctx, api })).skip, /closed/);
  assert.equal(refused((p) => (p.endsWith("issues/1") ? { closed_by: { login: "bot" } } : api(p)), "flisk-sh/x", "bot", () => true), false, "the job's own close is no answer");
});

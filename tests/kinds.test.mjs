// ADR 0082, part 2: a guard says what kind of project it is for, and one with nothing to look at "does not apply".
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GUARD_NAMES, cardOf, guardDir } from "../lib/guards.mjs";
import { KINDS, appliesTo, kindsOf } from "../lib/kinds.mjs";
import { CONFIG_KEYS } from "../lib/config.mjs";
import { caseDiff } from "../lib/diff.mjs";
import { resultTable } from "../lib/judge.mjs";
import { metrics } from "../lib/metrics.mjs";

const look = (files, more = {}) => kindsOf({ files: Object.keys(files), read: (f) => (f in files ? [files[f]].flat().join("") : null), ...more });
const GEL = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));

test("every guard has a card with its own name, known kinds and known settings", () => {
  for (const n of GUARD_NAMES) {
    const card = cardOf(n);
    assert.equal(card.name, n);
    assert.ok(card.kinds.length > 0, `${n} names no kind`);
    for (const k of card.kinds) assert.ok(Object.hasOwn(KINDS, k), `${n}: unknown kind ${k}`);
    for (const s of card.settings ?? []) assert.ok(CONFIG_KEYS.includes(s), `${n}: unknown setting ${s}`);
    if (card.optIn) assert.ok(card.settings?.length, `${n} is opt-in and names no setting`);
  }
});

// A kind that misses the guard's own bad cases would call a repository "does not apply" that the guard has work in.
test("a guard applies to its own bad cases", () => {
  for (const n of GUARD_NAMES) {
    const bad = JSON.parse(readFileSync(join(guardDir(n), "cases.json"), "utf8")).filter((c) => c.label === "bad");
    const seen = bad.filter((c) => appliesTo(cardOf(n), look(c.files ?? {}, { ctx: c.ctx, ...caseDiff(c.base, c.files) }), c.cfg ?? {}));
    assert.ok(seen.length * 2 >= bad.length, `${n} applies to ${seen.length} of its ${bad.length} bad cases: ${bad.filter((c) => !seen.includes(c)).map((c) => c.name).join("; ")}`);
  }
});

test("the kinds of a project come from its files", () => {
  assert.deepEqual(look({ "README.md": "# a" }).list(), ["any"]);
  assert.deepEqual(look({ "main.go": "package main", Dockerfile: "FROM scratch" }).list(), ["any", "docker"]);
  assert.deepEqual(look({ "bin/run": "#!/usr/bin/env bash\ntrue\n" }).list(), ["any", "shell"]);
  assert.deepEqual(look({ "wrangler.toml": "name='a'", "src/a.js": "return new Response(`<!doctype html><p>a</p>`)" }).list(), ["any", "js", "site", "worker"]);
  assert.deepEqual(look({ "src/a.js": 'app.post("/mcp", handler)' }).list(), ["any", "js", "mcp"]);
  assert.deepEqual(look({ "src/a.js": 'app.get("/api/x", handler)' }).list(), ["any", "js", "api"]);
  assert.deepEqual(look({ "a.py": 'model="gpt-5"' }).list(), ["any", "ai"]);
  assert.deepEqual(look({ ".github/workflows/a.yml": "on: [merge_group]\n" }).list(), ["any", "workflows", "merge-queue"]);
  assert.throws(() => look({}).has("cobol"), /unknown kind/);
});

test("test files and fixtures do not make a kind", () => {
  assert.equal(look({ "tests/page.html": "<html>" }).has("site"), false);
  assert.equal(look({ "test/fixtures/a.js": 'app.post("/mcp", h)' }).has("mcp"), false);
});

test("a file that cannot be read does not stop the run, and the guard keeps its pass", () => {
  assert.equal(kindsOf({ files: ["package.json"], read: () => { throw new Error("odd"); } }).has("mcp"), true);
});

test("pull-request next to another kind asks for both", () => {
  const card = { name: "x", kinds: ["api", "pull-request"] };
  const spec = { "openapi.json": "{}" };
  assert.equal(appliesTo(card, look(spec)), false);
  assert.equal(appliesTo(card, look({ "a.md": "" }, { changes: [{ status: "M", file: "a.md" }] })), false);
  assert.equal(appliesTo(card, look(spec, { changes: [{ status: "M", file: "openapi.json" }] })), true);
});

test("a setting makes a guard apply, and an opt-in guard needs one", () => {
  assert.equal(appliesTo(cardOf("click-map"), look({ "index.html": "<html>" })), false);
  assert.equal(appliesTo(cardOf("click-map"), look({ "a.md": "" }), { click_map: { url: "https://a.example" } }), true);
  assert.equal(appliesTo(cardOf("queue-cost-budget"), look({ "a.md": "" }), { queue: {} }), true);
});

test("the table puts findings first and never counts 'does not apply' as passed", () => {
  const results = [
    { guard: "a", level: "report", pass: true, findings: [] },
    { guard: "b", level: "report", pass: true, applies: false, findings: [] },
    { guard: "c", level: "report", pass: false, findings: [1] },
    { guard: "d", level: "block", pass: false, findings: [1, 2] },
  ];
  assert.deepEqual(resultTable(results).slice(2), ["| d | block | 2 finding(s) |", "| c | report | 1 finding(s) |", "", "1 passed, 1 do not apply (`gel run --all` lists them)"]);
  const all = resultTable(results, { all: true }).join("\n");
  assert.match(all, /\| a \| report \| pass \|/);
  assert.match(all, /\| b \| report \| does not apply \|/);
  assert.deepEqual(resultTable(results.slice(0, 1)), ["1 passed, 0 do not apply (`gel run --all` lists them)"]);
});

test("a run where a guard did not apply is no evidence to promote it", () => {
  const run = (applies) => ({ results: [{ guard: "a", level: "report", pass: true, findings: 0, ...(applies ? {} : { applies: false }) }] });
  assert.equal(metrics([run(true), run(false), run(false)]).guards[0].runs, 1);
});

test("gel run writes 'applies: false' to the record, and a finding always counts", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-kinds-"));
  const put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put("README.md", "# t\n");
  put("Dockerfile", "FROM alpine:3.20\nENV API_KEY=abc\n");
  const record = join(root, "record.jsonl");
  const env = { ...process.env, GITHUB_STEP_SUMMARY: "", GITHUB_OUTPUT: "", GITHUB_ACTIONS: "", GEL_CONFIG: '{"preset":"all"}' };
  const out = execFileSync(process.execPath, [GEL, "run", "--root", root, "--record", record], { encoding: "utf8", env });
  const by = Object.fromEntries(JSON.parse(readFileSync(record, "utf8")).results.map((r) => [r.guard, r]));
  assert.equal(by["docker-env-secret"].pass, false);
  assert.equal("applies" in by["docker-env-secret"], false);
  assert.deepEqual([by["docker-pip-binary"].pass, "applies" in by["docker-pip-binary"]], [true, false]);
  assert.deepEqual([by["mcp-server"].pass, by["mcp-server"].applies], [true, false]);
  assert.match(out, /\d+ passed, \d+ do not apply/);
});

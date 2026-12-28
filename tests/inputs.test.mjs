// GEL settings from CI inputs (GEL_MODE, GEL_BLOCK, GEL_REPORT, GEL_OFF, GEL_CONFIG).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadConfig, inputsReport, CONFIG_KEYS, INPUT_ENV } from "../lib/config.mjs";
import { GUARD_NAMES, guardDir, reportsByItself } from "../lib/guards.mjs";
import { sh } from "../lib/verify.mjs";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const repo = (cfg) => {
  const root = mkdtempSync(join(tmpdir(), "gel-in-"));
  if (cfg) { mkdirSync(join(root, "docs")); writeFileSync(join(root, "docs", "gel.json"), JSON.stringify(cfg)); }
  return root;
};
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !Object.values(INPUT_ENV).includes(k) && !k.startsWith("GITHUB_")));
const cli = (bin, args, root, env) => spawnSync(process.execPath, [at(bin), ...args], { cwd: root, encoding: "utf8", env: { ...clean, ...env } });

test("empty inputs are unset: the config is the same as with none", () => {
  const root = repo({ mode: "block" });
  const empty = Object.fromEntries(Object.values(INPUT_ENV).map((k) => [k, ""]));
  assert.deepEqual(loadConfig(root, empty), loadConfig(root, {}));
  assert.equal("inputs" in loadConfig(root, empty), false);
});

test("config merges objects and replaces arrays and scalars", () => {
  const root = repo({ ignore: ["a/**"], grasp: { core_words: 25, docs: ["x.md"] }, status: "active" });
  const cfg = loadConfig(root, { GEL_CONFIG: JSON.stringify({ ignore: ["b/**"], grasp: { core_words: 10 }, status: "archived" }) });
  assert.deepEqual(cfg.ignore, ["b/**"]);
  assert.deepEqual(cfg.grasp, { core_words: 10, docs: ["x.md"] });
  assert.equal(cfg.status, "archived");
});

test("mode overrides the file and the config input", () => {
  const cfg = loadConfig(repo({ mode: "report", house: "flisk" }), { GEL_MODE: "block", GEL_CONFIG: '{"mode":"report"}' });
  assert.equal(cfg.mode, "block");
  for (const g of GUARD_NAMES) assert.equal(cfg.guards[g], reportsByItself(g) ? "report" : "block", g);
});

test("block, report and off win over the file, config and mode report", () => {
  const cfg = loadConfig(repo({ guards: { "dead-links": "off", grasp: "block" } }), {
    GEL_MODE: "report", GEL_CONFIG: '{"guards":{"ice-score":"block"}}', GEL_BLOCK: "dead-links,\n cta-label", GEL_REPORT: "grasp", GEL_OFF: "ice-score  secret-scan",
  });
  assert.deepEqual(["dead-links", "cta-label", "grasp", "ice-score", "secret-scan"].map((g) => cfg.guards[g]), ["block", "block", "report", "off", "off"]);
});

test("the report names every changed guard and marks the lowered ones", () => {
  const { inputs } = loadConfig(repo({ preset: "all", mode: "block" }), { GEL_OFF: "dead-links", GEL_CONFIG: '{"ignore":["a"]}' });
  assert.deepEqual(inputs.changes, [{ guard: "dead-links", from: "block", to: "off", lowered: true }]);
  assert.deepEqual(inputsReport(inputs), ["CI inputs applied: off, config (ignore)", "", '    {"ignore":["a"]}', "", "- dead-links: block -> off (LOWERED)"]);
  const raised = loadConfig(repo({ preset: "all" }), { GEL_BLOCK: "grasp" }).inputs;
  assert.deepEqual(raised.changes, [{ guard: "grasp", from: "report", to: "block", lowered: false }]);
});

test("noConfigFile: only with neither a file nor a config input", () => {
  assert.equal(loadConfig(repo(null), { GEL_MODE: "block" }).noConfigFile, true);
  assert.equal(loadConfig(repo(null), { GEL_CONFIG: "{}" }).noConfigFile, undefined);
});

for (const [name, env, message] of [
  ["unknown guard in a list", { GEL_OFF: "dead-link" }, /unknown guard "dead-link" in the off input/],
  ["a name in two lists", { GEL_BLOCK: "grasp", GEL_OFF: "grasp" }, /"grasp" is in both/],
  ["invalid mode", { GEL_MODE: "Block" }, /mode input must be/],
  ["config not JSON", { GEL_CONFIG: "{mode: block}" }, /not valid JSON/],
  ["config not an object", { GEL_CONFIG: "[]" }, /must be a JSON object/],
  ["config null", { GEL_CONFIG: "null" }, /must be a JSON object/],
  ["unknown key", { GEL_CONFIG: '{"gaurds":{}}' }, /unknown key "gaurds"/],
  ["bad config mode", { GEL_CONFIG: '{"mode":"strict"}' }, /"mode" in the config input/],
  ["guards not an object", { GEL_CONFIG: '{"guards":["grasp"]}' }, /must be an object/],
  ["unknown config guard", { GEL_CONFIG: '{"guards":{"grap":"off"}}' }, /unknown guard "grap"/],
  ["ignore not an array", { GEL_CONFIG: '{"ignore":".github/**"}' }, /"ignore" in the config input must be an array/],
  ["ignore with a non-string", { GEL_CONFIG: '{"ignore":[1]}' }, /"ignore" in the config input must be an array/],
  ["bad level", { GEL_CONFIG: '{"guards":{"grasp":"warn"}}' }, /has level "warn"/],
]) {
  test(`fails loudly: ${name}`, () => {
    assert.throws(() => loadConfig(repo(null), env), message);
    const r = cli("bin/gel.mjs", ["run", "--root", "."], repo(null), env);
    assert.equal(r.status, 2);
    assert.match(r.stderr, message);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
    assert.equal(cli("bin/gel-ctx.mjs", ["ctx.json"], repo(null), env).status, 2);
  });
}

test("gel run prints the applied inputs once and honours them", () => {
  const root = repo(null);
  const r = cli("bin/gel.mjs", ["run", "--root", "."], root, { GEL_OFF: "secret-scan", GEL_MODE: "report" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout.match(/CI inputs applied: mode, off/g).length, 1);
  assert.match(r.stdout, /- secret-scan: block -> off \(LOWERED\)/);
  assert.doesNotMatch(r.stdout, /\| secret-scan \|/);
  assert.doesNotMatch(cli("bin/gel.mjs", ["run", "--root", "."], root, {}).stdout, /CI inputs/);
});

test("the project's own commands do not inherit the inputs", () => {
  process.env.GEL_OFF = "grasp";
  try { assert.equal(sh('printf "%s" "$GEL_OFF"', tmpdir()).stdout, ""); } finally { delete process.env.GEL_OFF; }
});

test("CONFIG_KEYS has every key a guard or command reads", () => {
  const sources = ["bin/gel.mjs", "lib/queue.mjs", "lib/lane.mjs", "lib/verify.mjs", "lib/grades.mjs", ...GUARD_NAMES.map((g) => relative(at("."), join(guardDir(g), "index.mjs")))];
  const read = new Set(sources.flatMap((f) => [...readFileSync(at(f), "utf8").matchAll(/\bcfg\??\.(?:\[")?([a-z][A-Za-z0-9_]*)/g)].map((m) => m[1])));
  for (const key of ["noConfigFile", "inputs", "json", "fresh", "unchosen"]) read.delete(key);
  assert.deepEqual([...read].filter((k) => !CONFIG_KEYS.includes(k)), []);
});

for (const file of ["action.yml", ".github/workflows/gel.yml"]) {
  test(`${file} passes every input through env and never into a script`, () => {
    const text = readFileSync(at(file), "utf8");
    for (const [input, env] of Object.entries(INPUT_ENV)) assert.ok(text.includes(`${env}: \${{ inputs.${input} }}`), env);
    for (const line of text.split("\n").filter((l) => /\$\{\{\s*inputs\.(mode|block|report|off|config)\b/.test(l))) assert.match(line, /^\s+(GEL_[A-Z]+|if): /);
  });
}

test("the run record keeps the inputs, the config values and the level changes", () => {
  const root = repo(null);
  const record = (env) => {
    const file = join(mkdtempSync(join(tmpdir(), "gel-rec-")), "r.jsonl");
    cli("bin/gel.mjs", ["run", "--root", ".", "--record", file], root, env);
    return JSON.parse(readFileSync(file, "utf8"));
  };
  assert.deepEqual(record({ GEL_OFF: "secret-scan", GEL_CONFIG: '{"ignore":["**"]}' }).inputs, {
    applied: ["off", "config"], levels: { "secret-scan": "off" }, config: { ignore: ["**"] },
    changes: [{ guard: "secret-scan", from: "block", to: "off", lowered: true }],
  });
  assert.equal("inputs" in record({}), false);
});

test("a config input that changes no level still shows its values", () => {
  const r = cli("bin/gel.mjs", ["run", "--root", "."], repo(null), { GEL_CONFIG: '{"ignore":["**"]}' });
  assert.match(r.stdout, /^ {4}\{"ignore":\["\*\*"\]\}$/m);
  assert.match(r.stdout, /no guard level differs .*can still weaken/);
});

test("asking for block in the config input never lowers a default-blocking guard", () => {
  const env = { GEL_CONFIG: '{"guards":{"pinned-actions":"block","secret-scan":"block"}}' };
  for (const file of [null, { guards: { "secret-scan": "report" } }]) {
    const cfg = loadConfig(repo(file), env);
    assert.deepEqual([cfg.guards["pinned-actions"], cfg.guards["secret-scan"]], ["block", "block"]);
    assert.deepEqual(cfg.inputs.changes.filter((c) => c.lowered), []);
  }
  assert.equal(loadConfig(repo({ mode: "report" }), env).guards["secret-scan"], "report");
});

test("gel-ctx writes only a .json file in the working directory or RUNNER_TEMP", () => {
  const root = repo(null);
  const env = { GITHUB_EVENT_PATH: "", RUNNER_TEMP: "" };
  for (const bad of ["../ctx.json", "/etc/ctx.json", "ctx.txt"]) {
    const r = cli("bin/gel-ctx.mjs", [bad], root, env);
    assert.equal(r.status, 2, bad);
    assert.match(r.stderr, /output must be a \.json file/);
  }
  assert.equal(cli("bin/gel-ctx.mjs", ["ctx.json"], root, env).status, 0);
});

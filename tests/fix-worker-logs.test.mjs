import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logsOn, fixWorkerLogs, reposWithoutLogs } from "../lib/fix-worker-logs.mjs";
import { run, parseJsonc } from "../guards/wrangler-observability/index.mjs";
import { outsideOf } from "../lib/fixers.mjs";

const passes = (f, t) => run({ files: [f], read: () => t }).pass;

test("TOML: a table at the end, every line above it kept", () => {
  const t = 'name = "w"\nmain = "src/index.ts"\n\n[vars]\nA = "1"\n\n\n';
  const out = logsOn(t, "wrangler.toml");
  assert.ok(out.startsWith(t.trimEnd()));
  assert.match(out, /\n\[observability\.logs\]\nenabled = true\ninvocation_logs = false\n$/);
  assert.ok(passes("wrangler.toml", out));
  assert.match(logsOn(out, "wrangler.toml"), /^!/, "a second run changes nothing");
});

test("JSONC: comments, addresses and a trailing comma survive", () => {
  const t = '// ours\n{\n  // the name\n  "name": "w", "main": "a.ts",\n  "vars": { "U": "https://x.example/" },\n}\n';
  const out = logsOn(t, "wrangler.jsonc");
  assert.deepEqual(parseJsonc(out), { observability: { logs: { enabled: true, invocation_logs: false } }, name: "w", main: "a.ts", vars: { U: "https://x.example/" } });
  assert.equal(out.replace(/ {2}"observability".*\n/, ""), t);
  assert.ok(passes("wrangler.jsonc", out));
});

test("does not start to record every request", () => {
  assert.match(logsOn('main = "a"\n', "wrangler.toml"), /invocation_logs = false/);
});

test("leaves for a person: a choice already made, Pages, no code, files it cannot read", () => {
  for (const [why, f, t] of [
    [/already says/, "wrangler.toml", 'main = "a"\n[observability]\nenabled = false\n'],
    [/already says/, "wrangler.toml", 'main = "a"\n# [observability] costs too much\n'],
    [/Pages/, "wrangler.toml", 'name = "p"\npages_build_output_dir = "dist"\n'],
    [/no `main`/, "wrangler.toml", 'name = "p"\n[assets]\ndirectory = "dist"\n'],
    [/not closed/, "wrangler.toml", 'main = "a"\nx = """\n'],
    [/not JSON/, "wrangler.json", '{ "main": '],
    [/one key per line/, "wrangler.json", '{ "main": "a" }'],
    [/Windows/, "wrangler.toml", 'main = "a"\r\n'],
  ]) assert.match(logsOn(t, f), why, t);
});

test("on disk: a test's config stays as it is", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-logs-"));
  mkdirSync(join(root, "tests/fixtures"), { recursive: true });
  const t = 'main = "a"\n', files = ["wrangler.toml", "tests/fixtures/wrangler.toml"];
  for (const f of files) writeFileSync(join(root, f), t);
  const res = fixWorkerLogs(root, files.map((file) => ({ file, line: 0 })));
  assert.deepEqual([res.files, res.fixed, res.unresolved.length], [["wrangler.toml"], 1, 1]);
  assert.equal(readFileSync(join(root, files[1]), "utf8"), t);
  assert.deepEqual(outsideOf("wrangler-observability", ["web/wrangler.jsonc", "src/a.ts"]), ["src/a.ts"]);
});

test("a file full of comment marks is read in one pass", () => {
  const t = `${"/**/".repeat(50_000)}/*${"*//*".repeat(50_000)}`;
  const start = Date.now();
  assert.match(logsOn(t, "wrangler.jsonc"), /not JSON/);
  assert.ok(Date.now() - start < 2000);
});

test("JSONC: escapes in strings, a brace in a leading comment, a comma before a comment", () => {
  const t = '/* { */\n{\n\t"main": "a\\\\", // ,}\n\t"x": ["// no", "\\"/*",], /* end */\n}\n';
  assert.deepEqual(parseJsonc(t), { main: "a\\", x: ["// no", '"/*'] });
  assert.deepEqual(parseJsonc(logsOn(t, "wrangler.jsonc")).observability, { logs: { enabled: true, invocation_logs: false } });
});

test("inline tables: only the Worker's own logs count", () => {
  assert.ok(passes("wrangler.toml", "observability = { head_sampling_rate = 1, enabled = true }\n"));
  assert.ok(!passes("wrangler.toml", "observability = { enabled = false }\n"));
});

test("a Worker without logs is found wherever its config is, also when its repository does not run GEL", () => {
  const off = 'main = "a"\n', on = logsOn(off, "wrangler.toml");
  const files = { "o/site website/wrangler.toml": off, "o/on wrangler.toml": on, "o/two wrangler.toml": on, "o/two workers/b/wrangler.toml": off, "o/chose wrangler.toml": `${off}# observability: no\n`, "o/static wrangler.toml": 'name = "s"\n', "o/tests tests/fixtures/wrangler.toml": off, "o/try spikes/x/wrangler.toml": off };
  const hit = (key, more) => ({ repo: key.split(" ")[0], path: key.split(" ")[1], private: false, fork: false, ...more });
  const warned = [];
  const hits = [...Object.keys(files).map((k) => hit(k)), hit("o/hidden wrangler.toml", { private: true }), hit("o/fork wrangler.toml", { fork: true }), hit("o/gone wrangler.toml")];
  const read = (repo, path) => { const t = files[`${repo} ${path}`]; if (t === undefined) throw new Error("404"); return t; };
  assert.deepEqual(reposWithoutLogs(hits, read, (m) => warned.push(m)), ["o/site", "o/two"]);
  assert.deepEqual(warned, ["o/gone: wrangler.toml could not be read"], "a private repository or a fork is not even read");
});

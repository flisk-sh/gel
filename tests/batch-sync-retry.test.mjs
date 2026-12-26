// The sync-retry producer: the service-jwt check gets three tries, and nothing else in the script or the repo moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import producer, { withRetry } from "../lib/batch/sync-retry.mjs";

const HEAD = "const SOURCE = 'https://example.test/';\n", TAIL = "const source = await res.text();\n";
const ONE = `${HEAD}const res = await fetch(SOURCE, { signal: AbortSignal.timeout(20_000) });\nif (!res.ok) throw new Error(\`answered \${res.status}\`);\n${TAIL}`;
const LOOP = `${HEAD}for (const file of ['a']) {\n  const res = await fetch(SOURCE + file, { signal: AbortSignal.timeout(20_000) });\n  if (!res.ok) throw new Error(\`answered \${res.status} for \${file}\`);\n  ${TAIL}}\n`;
const CI = "      - run: bun scripts/sync-service-jwt.mjs --check\n";
const plan = (files) => producer.plan({ read: (p) => files[p] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob", mode: "100644" })) }) });

// 0 is a network error
async function run(script, answers) {
  let calls = 0;
  const fetch = async () => { const status = answers[calls++]; if (!status) throw new Error("network"); return { ok: status === 200, status, text: async () => "" }; };
  const AsyncFunction = (async () => {}).constructor;
  try { await new AsyncFunction("fetch", "setTimeout", script)(fetch, (done) => done()); return `ok ${calls}`; } catch (e) { return `${e.message} ${calls}`; }
}

test("one bad answer passes, three fail, and a 404 fails at once", async () => {
  for (const [script, more] of [[ONE, ""], [LOOP, " for a"]]) {
    assert.equal(await run(script, [503, 200]), `answered 503${more} 1`);
    const out = withRetry(script);
    assert.equal(await run(out, [200]), "ok 1");
    assert.equal(await run(out, [503, 200]), "ok 2");
    assert.equal(await run(out, [0, 503, 200]), "ok 3");
    assert.equal(await run(out, [503, 503, 503, 200]), `answered 503${more} 3`);
    assert.equal(await run(out, [0, 0, 0, 200]), "network 3");
    assert.equal(await run(out, [404, 200]), `answered 404${more} 1`);
    assert.ok(out.startsWith(HEAD) && out.includes(TAIL));
  }
});

test("only a script that a workflow runs changes, and only once", () => {
  const script = "services/app/web/scripts/sync-service-jwt.mjs", ci = ".github/workflows/ci.yml";
  assert.deepEqual(plan({ [script]: ONE, [ci]: CI, "src/a.js": "x\n" }).files, [{ path: script, content: withRetry(ONE) }]);
  assert.match(plan({ [script]: ONE }).skip, /no workflow/);
  assert.match(plan({ [script]: withRetry(ONE), [ci]: CI }).skip, /already/);
  assert.match(plan({ [ci]: CI }).skip, /no sync script/);
});

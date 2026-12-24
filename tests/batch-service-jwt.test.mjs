// The service-jwt producer: every repo that takes the token file from flisk-sh/connectors gets its current version, and no other file moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planRepo } from "../lib/batch/plan.mjs";
import jwt, { copiesIn, SOURCE, TITLE } from "../lib/batch/service-jwt.mjs";

const SYNC = "const SOURCE = 'https://raw.githubusercontent.com/flisk-sh/connectors/main/worker/src/service-jwt.js';\n";
const state = { text: "new\n", last: "a".repeat(40) };
const plan = (files, over = {}) => jwt.plan({ repo: "flisk-sh/bot", state, read: (p) => files[p] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob", mode: "100644" })) }), ...over });

test("a stale copy is replaced by the source, wherever the package keeps it", () => {
  for (const [script, copy] of [["scripts/sync-service-jwt.mjs", "src/service-jwt.js"], ["scripts/sync-service-jwt.mjs", "worker/service-jwt.js"], ["services/app/web/scripts/sync-service-jwt.mjs", "services/app/web/src/service-jwt.js"]]) {
    const out = plan({ [script]: SYNC, [copy]: "old\n", "src/other.js": "x\n" });
    assert.deepEqual(out.files, [{ path: copy, content: "new\n" }]);
    assert.match(out.body, /connectors\/commit\/aaaaaaa/);
  }
});

test("a current copy, a repo without the sync script and the source itself are left alone", () => {
  assert.match(plan({ "scripts/sync-service-jwt.mjs": SYNC, "src/service-jwt.js": "new\n" }).skip, /current/);
  assert.match(plan({ "src/service-jwt.js": "their own\n" }).skip, /no copy/);
  assert.match(plan({ "scripts/sync-service-jwt.mjs": "// another source\n", "src/service-jwt.js": "old\n" }).skip, /no copy/);
  assert.match(plan({ "scripts/sync-service-jwt.mjs": SYNC, "src/service-jwt.js": "old\n" }, { repo: "flisk-sh/connectors" }).skip, /source/);
});

test("tests, build output and another package's file are not copies", () => {
  const read = () => SYNC;
  assert.deepEqual(copiesIn(["a/scripts/sync-service-jwt.mjs", "a/src/service-jwt.js", "b/src/service-jwt.js", "a/dist/service-jwt.js", "a/test/service-jwt.test.js"], read), ["a/src/service-jwt.js"]);
});

test("a file list GitHub cut short is an error, not a repo without a copy", () => {
  assert.throws(() => plan({}, { tree: () => ({ truncated: true, tree: [] }) }), /too long/);
});

test("the source is read once per run, and a file that is not the token file stops the producer", () => {
  const api = (text) => (p) => (p.includes("/contents/") ? { content: Buffer.from(text).toString("base64") } : [{ sha: "b".repeat(40) }]);
  const good = "export async function verifyServiceJwt(token) {}\n";
  assert.deepEqual(jwt.setup({ api: api(good) }), { text: good, last: "b".repeat(40) });
  assert.throws(() => jwt.setup({ api: api("") }), new RegExp(SOURCE));
});

test("it lands through the batch like the others", async () => {
  const files = { "scripts/sync-service-jwt.mjs": SYNC, "src/service-jwt.js": "old\n" };
  const { planned } = await planRepo([jwt], { repo: "flisk-sh/bot", read: (p) => files[p] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob" })) }), states: new Map([["service-jwt", state]]) });
  assert.deepEqual(planned.map((p) => [p.title, p.files.length]), [[TITLE, 1]]);
});

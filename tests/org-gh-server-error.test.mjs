// A 500 or a timeout of GitHub's own failed the whole batch run (run 53066430598, create-flisk). A call that changes nothing
// when made twice is made again; one that may have done something is not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { orgGh } from "../lib/org-pr.mjs";

// written out as they stand: what differs from run to run comes in by the environment, never into the code
const FAKE_GH = `const fs = require("fs"); fs.appendFileSync(process.env.COUNT, "x");
if (fs.readFileSync(process.env.COUNT, "utf8").length <= Number(process.env.FAILS)) { process.stderr.write(process.env.ERROR + "\\n"); process.exit(1); }
process.stdout.write('{"sha":"a"}');
`;
const CALLS = {
  "api read": (o) => o.api("repos/o/r"),
  "pr list": (o) => o.gh("pr", "list"),
  "post tree": (o) => o.post("repos/o/r/git/trees", {}),
  "pr comment": (o) => o.gh("pr", "comment", "u", "--body", "b"),
  "api delete": (o) => o.gh("api", "-X", "DELETE", "repos/o/r"),
  "post issue": (o) => o.post("repos/o/r/issues", {}),
  "post ref": (o) => o.post("repos/o/r/git/refs", {}),
};

/** Makes one of CALLS against a gh that fails `fails` times with `error`, and says how often gh ran and what came back. */
async function run(name, { error, fails }) {
  const dir = mkdtempSync(join(tmpdir(), "org-500-"));
  const before = { ...process.env };
  try {
    const gh = join(dir, "gh"), count = join(dir, "count");
    writeFileSync(gh, `#!${process.execPath}\n${FAKE_GH}`);
    chmodSync(gh, 0o755);
    Object.assign(process.env, { GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "", GEL_RETRY_MS: "1", COUNT: count, FAILS: "0", ERROR: error });
    const org = orgGh([], () => 1); // a dry run asks for the login once: that call is left out of the count
    writeFileSync(count, "");
    process.env.FAILS = String(fails);
    let out = "ok";
    try { CALLS[name](org); } catch { out = "failed"; }
    return [out, readFileSync(count, "utf8").length];
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in before)) delete process.env[k];
    Object.assign(process.env, before);
    rmSync(dir, { recursive: true, force: true });
  }
}

const E500 = "gh: Internal Server Error (HTTP 500)";
const SLOW = "gh: Sorry, your request timed out.  It's likely that your input was too large to process. (HTTP 422)";

test("a read and a git object are asked again after GitHub's own error, three times at most", async () => {
  assert.deepEqual(await run("api read", { error: E500, fails: 1 }), ["ok", 2]);
  assert.deepEqual(await run("pr list", { error: E500, fails: 2 }), ["ok", 3]);
  assert.deepEqual(await run("post tree", { error: SLOW, fails: 1 }), ["ok", 2]);
  assert.deepEqual(await run("api read", { error: E500, fails: 9 }), ["failed", 3]);
});
test("what may already have happened, and what is not GitHub's fault, is not asked again", async () => {
  assert.deepEqual(await run("pr comment", { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(await run("api delete", { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(await run("post issue", { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(await run("post ref", { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(await run("api read", { error: "gh: Not Found (HTTP 404)", fails: 1 }), ["failed", 1]);
});

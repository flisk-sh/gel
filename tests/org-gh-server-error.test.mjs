// A 500 or a timeout of GitHub's own failed the whole batch run (run 53066430598, create-flisk). A call that changes nothing
// when made twice is made again; one that may have done something is not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, chmodSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

/** Makes `call` against a gh that fails `fails` times with `error`, and says how often gh ran and what came back. */
function run(call, { error, fails }) {
  const dir = mkdtempSync(join(tmpdir(), "org-500-"));
  try {
    const gh = join(dir, "gh"), count = join(dir, "count");
    writeFileSync(count, "");
    writeFileSync(gh, `#!${process.execPath}\nconst fs = require("fs"); fs.appendFileSync(${JSON.stringify(count)}, "x");\nif (fs.readFileSync(${JSON.stringify(count)}, "utf8").length <= ${fails}) { process.stderr.write(${JSON.stringify(error)} + "\\n"); process.exit(1); }\nprocess.stdout.write('{"sha":"a"}');\n`);
    chmodSync(gh, 0o755);
    const probe = `import { orgGh } from ${JSON.stringify(new URL("../lib/org-pr.mjs", import.meta.url).href)}; const o = orgGh([], () => 1); try { ${call}; console.log("ok"); } catch { console.log("failed"); }`;
    // GEL_BOT_LOGIN unset and no --apply: orgGh asks for the login once; that call is left out of the count
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", probe.replace("const o = orgGh([], () => 1);", `const o = orgGh([], () => 1); (await import("node:fs")).writeFileSync(${JSON.stringify(count)}, "");`)], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "", GEL_RETRY_MS: "1" } }).trim();
    return [out, readFileSync(count, "utf8").length];
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const E500 = "gh: Internal Server Error (HTTP 500)";
const SLOW = "gh: Sorry, your request timed out.  It's likely that your input was too large to process. (HTTP 422)";

test("a read and a git object are asked again after GitHub's own error, three times at most", () => {
  assert.deepEqual(run(`o.api("repos/o/r")`, { error: E500, fails: 1 }), ["ok", 2]);
  assert.deepEqual(run(`o.gh("pr", "list")`, { error: E500, fails: 2 }), ["ok", 3]);
  assert.deepEqual(run(`o.post("repos/o/r/git/trees", {})`, { error: SLOW, fails: 1 }), ["ok", 2]);
  assert.deepEqual(run(`o.api("repos/o/r")`, { error: E500, fails: 9 }), ["failed", 3]);
});
test("what may already have happened, and what is not GitHub's fault, is not asked again", () => {
  assert.deepEqual(run(`o.gh("pr", "comment", "u", "--body", "b")`, { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(run(`o.gh("api", "-X", "DELETE", "repos/o/r")`, { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(run(`o.post("repos/o/r/issues", {})`, { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(run(`o.post("repos/o/r/git/refs", {})`, { error: E500, fails: 1 }), ["failed", 1]);
  assert.deepEqual(run(`o.api("repos/o/r")`, { error: "gh: Not Found (HTTP 404)", fails: 1 }), ["failed", 1]);
});

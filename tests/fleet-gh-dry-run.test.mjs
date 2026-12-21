// fleetGh in a dry run: it knows the job's own login, so a fleet job's dry run does not take its own PR commits for hand commits
// (Fix Dependabot alerts dry run 50841754487 listed 7 of its own PRs as "left"), and a job that reads me.login does not throw.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { handMade } from "../lib/fleet-pr.mjs";
test("a dry run knows the job's own login, so the job's own PR commits are not taken for hand commits", () => {
  const dir = mkdtempSync(join(tmpdir(), "fleet-me-"));
  try {
    const gh = join(dir, "gh");
    // answers only the App bot's user lookup, as the GEL token's bot-login output names it
    writeFileSync(gh, `#!${process.execPath}\nconst a = process.argv.slice(2).join(" ");\nif (a === "api users/flisk-gel%5Bbot%5D") process.stdout.write(JSON.stringify({ login: "flisk-gel[bot]", id: 370892715 }));\nelse { process.stderr.write("HTTP 404: Not Found\\n"); process.exit(1); }\n`);
    chmodSync(gh, 0o755);
    const probe = `import { fleetGh } from ${JSON.stringify(new URL("../lib/fleet-pr.mjs", import.meta.url).href)}; console.log(JSON.stringify(fleetGh([], () => 1).me));`;
    const run = (env) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", probe], { encoding: "utf8", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", ...env } }));
    const me = run({ GEL_BOT_LOGIN: "flisk-gel[bot]" });
    assert.equal(me.login, "flisk-gel[bot]");
    // studio#81 as the pulls API lists it: one commit, by the App, with the job's own headline
    const own = [{ author: { login: "flisk-gel[bot]" }, commit: { message: "fix(deps): update pdfjs-dist, sharp, zod for Dependabot alerts (GEL)\n\nSigned-off-by: x" } }];
    assert.equal(handMade(own, me.login, /^fix\(deps\): update .* for Dependabot alerts \(GEL\)$/), false);
    // no readable account in a dry run: it still runs, with no login
    assert.equal(run({ GEL_BOT_LOGIN: "" }), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

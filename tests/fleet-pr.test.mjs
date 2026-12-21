// The rules every fleet job keeps. A new job that breaks one fails here, so nobody has to remember them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { handMade, makeSettle } from "../lib/fleet-pr.mjs";
import { RETRY, FLEET } from "../lib/merge-green.mjs";

const scripts = readdirSync(new URL("../scripts/", import.meta.url)).filter((f) => f.endsWith(".mjs")).map((f) => [f, readFileSync(new URL(`../scripts/${f}`, import.meta.url), "utf8")]);

test("a job that force-updates a branch checks it for hand commits first", () => {
  // autofix rebuilds only PRs whose commits are all its own (lib/stale-pr.mjs); mcp-promote resets a branch with no open PR
  const own = ["autofix.mjs", "mcp-promote.mjs"];
  const bad = scripts.filter(([f, text]) => !own.includes(f) && /\bsha\b[^{}\n]*, force: true|"push"[^\n]*"--force"/.test(text) && !/\b(heldByHand|handMade)\(/.test(text));
  assert.deepEqual(bad.map(([f]) => f), []);
});

test("no job arms auto-merge, except the revert of a broken MCP fix", () => {
  // the revert must land at once, on the required checks
  const bad = scripts.filter(([f, text]) => f !== "mcp-verify.mjs" && text.includes('"--auto"'));
  assert.deepEqual(bad.map(([f]) => f), []);
});

test("every branch a fleet job hands to the merge job is one it merges", () => {
  for (const [f, text] of scripts) {
    if (!/makeSettle\(|disarm\(/.test(text)) continue;
    const branches = [...text.matchAll(/const (?:BRANCH|PROMOTE|REFRESH) = "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(branches.length, f);
    for (const b of branches) assert.ok(FLEET.includes(b), `${f}: ${b}`);
  }
});

test("the merge job's own retry commit does not count as a hand commit, and a title may change from run to run", () => {
  const commit = (login, message) => ({ author: { login }, commit: { message } });
  const title = /^chore\(gel\): bump pin to [0-9a-f]+$/;
  assert.equal(handMade([commit("bot", "chore(gel): bump pin to abc1234"), commit("bot", RETRY)], "bot", title), false);
  assert.equal(handMade([commit("bot", "chore(gel): bump pin to abc1234"), commit("bot", "fix by hand")], "bot", title), true);
  assert.equal(handMade([commit("someone", RETRY)], "bot", title), true);
});

test("settling a fleet PR takes auto-merge off and merges nothing", () => {
  const calls = [], tally = { waiting: 0 };
  makeSettle({ gh: (...a) => calls.push(a.join(" ")), tally, log: () => {} })("o/r", "main", "u");
  assert.deepEqual(calls, ["pr merge u --disable-auto"]);
  assert.equal(tally.waiting, 1);
});

test("a dry run knows the job's own login, so the job's own PR commits are not taken for hand commits", async () => {
  const { mkdtempSync, writeFileSync, chmodSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { execFileSync } = await import("node:child_process");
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

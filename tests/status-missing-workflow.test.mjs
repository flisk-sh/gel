// One wrong entry in lib/jobs.mjs must not stop the status page (#590): the first page never appeared because the register named
// bump-pins.yml after it was deleted. Runs the real script on a copy of GEL, with a gh and a fetch that stay off the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

const root = join(import.meta.dirname, "..");
const NO_FILE = "codeowners.yml", UNKNOWN = "site-watch.yml", FINE = "heartbeat.yml";

const GH = `#!${process.execPath}
const a = process.argv.slice(2).join(" ");
if (a.startsWith("api graphql")) process.stdout.write(JSON.stringify({ issueCount: 0, nodes: [] }));
else if (a.includes("/workflows/${UNKNOWN}")) { process.stderr.write("gh: Not Found (HTTP 404)\\n"); process.exit(1); }
else process.stdout.write(JSON.stringify({ workflow_runs: [{ event: "push", head_branch: "main", conclusion: "success", created_at: new Date().toISOString(), html_url: "https://github.com/flisk-sh/gel/actions/runs/1" }] }));
`;

test("a register entry without a workflow is one red row, and the page is still written", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-status-"));
  try {
    for (const d of ["lib", "guards", "house", "scripts", ".github/workflows", "package.json"]) cpSync(join(root, d), join(dir, d), { recursive: true });
    rmSync(join(dir, ".github/workflows", NO_FILE));
    const gh = join(dir, "gh"), out = join(dir, "out");
    writeFileSync(gh, GH);
    chmodSync(gh, 0o755);
    mkdirSync(out);
    const offline = "data:text/javascript,globalThis.fetch=async()=>{throw new Error('offline')}";
    execFileSync(process.execPath, ["--import", offline, join(dir, "scripts/status.mjs"), "--out", out], { encoding: "utf8", stdio: "pipe", env: { ...process.env, GH_BIN: gh, GEL_PAUSE: "", GEL_BOT_LOGIN: "" } });

    const { jobs } = JSON.parse(readFileSync(join(out, "status.json"), "utf8"));
    const bad = jobs.filter((j) => j.state !== "works").map((j) => [j.file, j.state]);
    assert.deepEqual(bad.sort(), [[NO_FILE, "never ran"], [UNKNOWN, "never ran"]]);
    const md = readFileSync(join(out, "status.md"), "utf8");
    assert.match(md, /\| `codeowners` \| 🔴 never ran \| - \| - \|/);
    assert.match(md, new RegExp(`\\| \`${FINE.replace(".yml", "")}\` \\| \\[✅ works\\]`));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

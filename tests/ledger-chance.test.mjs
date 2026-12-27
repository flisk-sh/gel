// A check that failed by chance is told from a real failure (docs/adr/0056). Calling a real failure temporary is the worse mistake, so most of
// these are real failures that look like a broken download.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chance, onlyDownloads } from "../ledger/chance.mjs";
import { Ledger } from "../ledger/engine.mjs";
import { DAY } from "../ledger/kinds.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";
import { chanceOf, pulls } from "../ledger/tell.mjs";

const SMOKE = "🚀 Flisk end-to-end smoke test (latest)", GUARDS = "gel / GEL guards", H = 3_600_000, NOW = Date.parse("2026-12-25T07:33:00Z");
// the step of flisk-saas-starter#139, as its workflow has it
const TILT = ['curl --proto =https -fsSL -o "$RUNNER_TEMP/gel-install.sh" https://raw.githubusercontent.com/tilt-dev/tilt/092543a936d99799363f3cf974f75815eef2307c/scripts/install.sh', 'echo "ec9cc1204685b401984ef18c5b6b8151a2ba7a778d45aebcfacf6a61d5accc1b  $RUNNER_TEMP/gel-install.sh" | shasum -a 256 -c -', 'bash "$RUNNER_TEMP/gel-install.sh"'];
const stamp = (lines) => lines.map((l) => `2026-12-25T07:27:59.1234567Z ${l}`).join("\n");
const logOf = ({ script = TILT, out = ["curl: (22) The requested URL returned error: 503"], exit = 22 } = {}) => stamp([`##[group]Run ${script[0]}`, ...script.map((l) => `\u001b[36;1m${l}\u001b[0m`), "shell: /usr/bin/bash -e {0}", "##[endgroup]", ...out, `##[error]Process completed with exit code ${exit}.`, "Post job cleanup."]);
const jobOf = (over = {}) => ({ conclusion: "failure", run_attempt: 1, steps: [{ name: "Set up job", conclusion: "success" }, { name: "Install Tilt", conclusion: "failure" }, { name: "Smoke test", conclusion: "skipped" }], ...over });
const check = (id, name, over = {}) => ({ id, name, status: "completed", conclusion: "failure", app: { slug: "github-actions" }, ...over });
const guardLog = (...errors) => stamp(["##[group]Run node bin/gel.mjs", "shell: /usr/bin/bash -e {0}", "##[endgroup]", ...errors.map((e) => `##[error]${e}`), "##[error]Process completed with exit code 1."]);
const ECHO = `done-without-green: claims green, but "${SMOKE}" is failure`;
const ask = ({ runs = [check(1, SMOKE)], statuses = [], log = logOf(), job = jobOf(), guard = guardLog(ECHO) } = {}) => chance({ runs, statuses }, async (id) => (id === 1 ? { job, log } : { job: jobOf(), log: guard }));

test("flisk-saas-starter#139: a download that got a 503, and the guards that are red only because of it", async () => {
  const why = "Flisk end-to-end smoke test (latest): a download failed (HTTP 503) in the step Install Tilt";
  assert.equal(await ask({ runs: [check(1, SMOKE), check(2, GUARDS), check(3, "pinned", { conclusion: "success" })] }), why);
  assert.equal(await ask(), why);
  assert.match(await ask({ log: logOf({ out: ["curl: (6) Could not resolve host: raw.githubusercontent.com"], exit: 6 }) }), /the address was not found/);
});

test("a real failure is never called temporary", async () => {
  const real = {
    "a missing file": { log: logOf({ out: ["curl: (22) The requested URL returned error: 404"] }) },
    "the words of a download error in a test's output": { log: logOf({ script: ["npm test"], out: ["not ok 3 - answers 503", "curl: (22) The requested URL returned error: 503"], exit: 22 }) },
    "an exit code that is not curl's": { log: logOf({ exit: 1 }) },
    "curl did not speak last": { log: logOf({ out: ["curl: (22) The requested URL returned error: 503", "gel-install.sh: FAILED"], exit: 22 }) },
    "a checksum that does not match": { log: logOf({ out: ["shasum: WARNING: 1 computed checksum did NOT match"], exit: 1 }) },
    "our own site is down": { log: logOf({ script: ["curl -fsS https://flisk.si/health"] }) },
    "the app under test answers 503": { log: logOf({ script: [TILT[0], "curl -fsS http://localhost:3000/health"] }) },
    "an address nobody can see": { log: logOf({ script: [TILT[0], 'curl -fsS "$URL"'] }) },
    "a second error in the job": { log: `${logOf()}\n${stamp(["##[error]Test failed"])}` },
    "a second failed step": { job: jobOf({ steps: [{ name: "Install Tilt", conclusion: "failure" }, { name: "Report", conclusion: "failure" }] }) },
    "the same failure after a new try": { job: jobOf({ run_attempt: 2 }) },
    "another check is red for its own reason": { runs: [check(1, SMOKE), check(4, "Test")] },
    "a check of another app is red": { runs: [check(1, SMOKE), check(4, "SonarCloud Code Analysis", { app: { slug: "sonarqubecloud" } })] },
    "a commit status is red": { statuses: [{ state: "failure", context: "deploy" }] },
    "a check was cancelled": { runs: [check(1, SMOKE), check(4, "Test", { conclusion: "cancelled" })] },
    "a check still runs": { runs: [check(1, SMOKE), check(4, "Test", { status: "in_progress", conclusion: null })] },
    "the guards found something else too": { runs: [check(1, SMOKE), check(2, GUARDS)], guard: guardLog(ECHO, "secret-scan: a key in config.js") },
    "the guards alone are red": { runs: [check(2, GUARDS)] },
    "the guards say nothing": { runs: [check(1, SMOKE), check(2, GUARDS)], guard: guardLog() },
    "nothing is red": { runs: [check(1, SMOKE, { conclusion: "success" })] },
    "an empty log": { log: "" },
  };
  for (const [name, given] of Object.entries(real)) assert.equal(await ask(given), null, name);
});

// fleet's last job, as its workflow has it: red because a job before it is
const SUM = ['echo "$RESULTS"', "for result in $RESULTS; do", '  case "$result" in success | skipped) ;; *) exit 1 ;; esac', "done"];
const sumLog = (results, script = SUM) => stamp([`##[group]Run ${script[0]}`, ...script.map((l) => `\u001b[36;1m${l}\u001b[0m`), "shell: /usr/bin/bash -e {0}", "env:", `  RESULTS: ${results}`, "##[endgroup]", results, "##[error]Process completed with exit code 1."]);
const withSum = (log, first = { job: jobOf(), log: logOf() }) => chance({ runs: [check(1, SMOKE), check(5, "CI passed")], statuses: [] }, async (id) => (id === 1 ? first : { job: jobOf(), log }));

test("the job that only sums up the others is red because of them, and proves nothing by itself", async () => {
  assert.equal(await withSum(sumLog("success failure")), "Flisk end-to-end smoke test (latest): a download failed (HTTP 503) in the step Install Tilt");
  assert.equal(await withSum(sumLog("failure cancelled")), null, "a job was cancelled");
  assert.equal(await withSum(sumLog("success success")), null, "nothing before it failed");
  assert.equal(await withSum(sumLog("success failure", ["npm test", ...SUM])), null, "it does something else too");
  assert.equal(await withSum(sumLog("success failure"), { job: jobOf(), log: sumLog("failure") }), null, "no download failed");
});

test("fleet#307: a download inside a script of the repository stays a real failure", async () => {
  const log = logOf({ script: ["bunx wrangler@4 deploy --dry-run --outdir dist-worker"], out: ["curl: (22) The requested URL returned error: 503", "ERROR Running custom build `sh scripts/fetch-browserpod.sh` failed."], exit: 1 });
  assert.equal(await ask({ log }), null);
});

test("only a step that downloads from outside and installs it counts", () => {
  assert.equal(onlyDownloads(TILT.join("\n")), true);
  assert.equal(onlyDownloads(TILT.join("\n").replace("-fsSL ", "-fsSL --retry 5 --retry-all-errors ")), true, "as the autofix writes it since 2026-12-27");
  assert.equal(onlyDownloads("curl -fsSL \\\n  https://github.com/a/b/releases/download/v1/b.tgz | sudo tar -xz -C /usr/local/bin"), true);
  for (const more of ["npm test", "./smoke.sh", "bash scripts/smoke.sh", "bash -c 'npm test'", 'echo "$(npm test)"', "bash \"$RUNNER_TEMP/../work/smoke.sh\"", "curl -fsS https://raw.githubusercontent.com/flisk-sh/flisk/main/install.sh", "curl -fsS localhost:3000", "curl -fsS https://github.com.evil.example/x", "curl -fsS http://github.com/x", "if true; then curl -fsS https://github.com/x; fi"]) assert.equal(onlyDownloads(`${TILT[0]}\n${more}`), false, more);
  assert.equal(onlyDownloads("echo hello"), false);
});

const github = ({ checks = [check(1, SMOKE), check(2, GUARDS)], total } = {}) => async (method, path) => {
  assert.equal(method, "GET", path);
  if (path.endsWith("/runs/3/jobs")) return { jobs: [{ id: 9 }] };
  if (path === "repos/flisk-sh/starter") return { private: false };
  if (path === "repos/flisk-sh/starter/pulls/139") return { head: { sha: "abc" }, body: "" };
  if (path.includes("/check-runs")) return { total_count: total ?? checks.length, check_runs: checks };
  if (path.includes("/status")) return { total_count: 0, statuses: [] };
  if (path.includes("/actions/jobs/")) return jobOf();
  throw new Error(path);
};
const readLog = async (_, id) => (id === 9 ? stamp(["##[group]Run node scripts/merge-green.mjs", "skip  https://github.com/flisk-sh/starter/pull/139 GEL-only batch: required checks failed: gel / GEL guards"]) : id === 1 ? logOf() : guardLog(ECHO));

test("the newest run of a check counts, and a list that is not complete proves nothing", async () => {
  const p = { repo: "flisk-sh/starter", number: 139 };
  assert.match(await chanceOf(p, github(), readLog), /HTTP 503/);
  assert.equal(await chanceOf(p, github({ total: 101 }), readLog), null);
  const again = [check(1, SMOKE, { started_at: "2026-12-25T07:27:00Z" }), check(5, SMOKE, { started_at: "2026-12-25T08:00:00Z", conclusion: "success" })];
  assert.equal(await chanceOf(p, github({ checks: again }), readLog), null);
});

const see = (l, at, chance, why = "checks failed: a") => { l.apply({ id: `pulls ${at}`, type: "pulls.seen", at, pulls: [{ repo: "flisk-sh/starter", number: 139, verdict: "skip", why, public: true, ...(chance === undefined ? {} : { chance }) }] }, at); l.tick(at); return l.get("pull:flisk-sh/starter#139"); };

test("the ledger shows it as stalled with its cause at once, and does nothing", async () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  const event = await pulls({ id: 3, updated_at: new Date(NOW).toISOString() }, { github: github(), readLog });
  l.apply(event, NOW);
  assert.equal(l.get("pull:flisk-sh/starter#139").cause, "failed by chance");
  assert.match(page(l, NOW), /1 of 1 pieces of work is stalled[\s\S]*<td>stalled<\/td>[\s\S]*a download failed \(HTTP 503\) in the step Install Tilt[\s\S]*failed by chance/);
  assert.deepEqual([l.commands("queued"), l.inbox()], [[], []]);
  assert.equal(l.audit("pull:flisk-sh/starter#139").filter((a) => /would rerun/.test(a.what)).length, 1);
});

test("it is over when the check fails for a real reason or passes, and stays when GitHub could not be read", () => {
  const l = new Ledger(nodeStore());
  assert.equal(see(l, NOW, "x: HTTP 503").cause, "failed by chance");
  const still = see(l, NOW + H, undefined);
  assert.deepEqual([still.cause, still.waits_on, still.since], ["failed by chance", "a new try of x: HTTP 503", NOW]);
  assert.equal(l.audit(still.id).filter((a) => /would rerun/.test(a.what)).length, 1);
  const real = see(l, NOW + 2 * H, null);
  assert.deepEqual([real.cause, real.waits_on, real.deadline], [null, "checks failed: a", NOW + 2 * H + DAY]);
  see(l, NOW + 3 * H, "x: HTTP 503");
  assert.equal(see(l, NOW + 4 * H, undefined, "draft").cause, null);
});

test("a log that cannot be read is said, and is not taken for an answer", async () => {
  const said = [], event = await pulls({ id: 3, updated_at: new Date(NOW).toISOString() }, { github: github(), readLog: async (r, id) => { if (id !== 9) throw new Error("GitHub answered 403 for a log"); return readLog(r, id); }, say: (s) => said.push(s) });
  assert.equal("chance" in event.pulls[0], false);
  assert.match(said[0], /starter#139 is red: GitHub answered 403/);
});

#!/usr/bin/env node
// Watches the merge job from outside: ends a run that hangs in its only slot, starts the job or the heartbeat when nothing else did,
// and keeps one issue open while green pull requests still wait (lib/merge-health.mjs, docs/adr/0052). Dry run unless --apply.
// Needs GH_TOKEN with actions: write and issues: write, and GITHUB_REPOSITORY. Kill switch: the repository variable GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readCheckRuns } from "../lib/check-runs.mjs";
import { SETTLE_MS, SINCE } from "../lib/merge-green.mjs";
import { ghBin } from "../lib/org-pr.mjs";
import { BEAT, MERGE, TITLE, body, judge, readySince, readyUrls } from "../lib/merge-health.mjs";
import { raise, resolve } from "../lib/stuck.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const apply = process.argv.includes("--apply");
const home = process.env.GITHUB_REPOSITORY ?? "flisk-sh/gel";
const gh = (a) => execFileSync(ghBin(), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26, timeout: 60_000 });
const api = (path) => JSON.parse(gh(["api", path]));
const line = (e) => String(e.stderr || e.message).split("\n")[0];
let broken = 0;

const runsOf = (file) => api(`repos/${home}/actions/workflows/${file}/runs?per_page=100`).workflow_runs.map((r) => {
  // the run's own times start when it got in line; only its job tells when it got the slot
  const job = file === MERGE && r.status !== "completed" ? api(`repos/${home}/actions/runs/${r.id}/jobs`).jobs[0] : null;
  return { id: r.id, event: r.event, status: r.status, conclusion: r.conclusion, created_at: r.created_at, updated_at: r.updated_at, since: job ? job.started_at ?? job.created_at : null };
});

function readyNow() {
  // the job's own rules, read only: no copy of them to keep in step
  const out = execFileSync(process.execPath, [fileURLToPath(new URL("./merge-green.mjs", import.meta.url)), "--org", home.split("/")[0], "--wait", "0"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26, timeout: 5 * 60_000 });
  return readyUrls(out).flatMap((url) => {
    const [repo, n] = url.replace("https://github.com/", "").split("/pull/");
    const pr = api(`repos/${repo}/pulls/${n}`);
    // Dependabot's, the autofix's and the old ones are merged a few per run on purpose, so a wait says nothing about the job
    if (!pr.head.ref.startsWith("claude/") || pr.created_at < SINCE) return [];
    return [{ url, since: readySince({
      createdAt: pr.created_at, settleMs: SETTLE_MS,
      pushedAt: api(`repos/${repo}/commits/${pr.head.sha}`).commit.committer.date,
      checks: readCheckRuns(api, repo, pr.head.sha),
      timeline: JSON.parse(gh(["api", "--paginate", "--slurp", `repos/${repo}/issues/${n}/timeline?per_page=100`])).flat(),
    }) }];
  });
}

const now = Date.now();
const runs = runsOf(MERGE), beats = runsOf(BEAT);
let ready = [];
// the job itself is watched even when the pull requests cannot be read
try { ready = readyNow(); } catch (e) { broken++; console.log(`fail  cannot read which pull requests are ready: ${line(e)}`); }
const { cancel, start, alarm } = judge({ runs, beats, ready, now });
for (const p of ready) console.log(`ready ${p.url} since ${p.since}`);

const did = [];
const act = (what, args) => {
  console.log(`${apply ? "do   " : "would"} ${what}`);
  if (!apply) return;
  try { gh(args); did.push(what); } catch (e) { alarm.push(`GEL could not do this: ${what} (${line(e)}).`); }
};
for (const c of cancel) act(`${c.force ? "force-cancel" : "cancel"} merge run ${c.id}: ${c.why}`, ["api", "-X", "POST", `repos/${home}/actions/runs/${c.id}/${c.force ? "force-cancel" : "cancel"}`]);
for (const s of start) {
  // a workflow someone turned off stays off
  if (api(`repos/${home}/actions/workflows/${s.file}`).state !== "active") { alarm.push(`${s.file} is turned off, so GEL did not start it.`); continue; }
  act(`start ${s.file}: ${s.why}`, ["workflow", "run", s.file, "--repo", home]);
}
for (const a of alarm) console.log(`alarm ${a}`);
if (!cancel.length && !start.length && !alarm.length) console.log(`ok    ${ready.length} pull request(s) ready, none for too long`);
if (apply) {
  if (alarm.length) console.log(raise(gh, home, TITLE, body({ alarm, did, now })));
  else if (!broken && resolve(gh, home, TITLE, "The merge job keeps up again.")) console.log("alarm closed");
}
process.exitCode = broken ? 1 : 0;

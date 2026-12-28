// The code-alerts job (ADR 0021): ask GitHub's autofix for a fix of each open CodeQL alert, open one pull request per repository
// and rule, and merge the ones whose fix is local once the scanner confirms it.
//
//   node scripts/alert-fix.mjs [--max 10] [--wip 20] [--repo owner/name] [--minutes 15] [--dry-run]
// GH_TOKEN needs code scanning alerts, contents and pull requests: write. Without a token it is a dry run. GEL_PAUSE=1 stops it.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { readWorkflowRuns } from "../lib/check-runs.mjs";
import { budget, isPaused } from "../lib/brakes.mjs";
import { CO_AUTHOR } from "../lib/credit.mjs";
import { editsFlagged, fixable, groups, holdMerge, isAlertBranch, looksOurs, overview, refusal, refuse, rejectedFix, scannedClean, sharedSource, turnedDown } from "../lib/fix-alerts.mjs";
import { pushesPath } from "../lib/merge-green.mjs";
import { readOpen } from "../lib/reviews.mjs";
import { readinessLines } from "../lib/pr-body.mjs";
import { SANDBOXES } from "../lib/sandbox.mjs";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const ORG = "flisk-sh", ONLY = opt("repo", "");
const dry = args.includes("--dry-run") || !process.env.GH_TOKEN;
const DEADLINE = Date.now() + Number(opt("minutes", 15)) * 60_000;
const gh = (...a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 }); // NOSONAR S4036: the gh on PATH, like every script here
const NETWORK = /TLS handshake|timeout|connection reset|EOF|HTTP 5\d\d/i;
// a read that fails on the network is tried again; a write is not, it may have landed
const json = (...a) => {
  for (let i = 0; ; i++) {
    try { return JSON.parse(gh(...a)); } catch (e) { if (i >= 3 || a.includes("-X") || !NETWORK.test(String(e?.stderr))) throw e; }
  }
};
const why = (e) => String(e?.stderr || e?.message || e).trim().split("\n")[0].slice(0, 200);
const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${s}\n`); };
const sleep = (s) => new Promise((done) => setTimeout(done, s * 1000));

log(`## GEL code alerts${dry ? " (dry run)" : ""}`);
if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }

const alerts = json("api", "--paginate", "--slurp", `orgs/${ORG}/code-scanning/alerts?state=open&per_page=100`).flat();
const skip = new Set([...SANDBOXES].map((name) => `${ORG}/${name}`));
for (const r of json("repo", "list", ORG, "--limit", "500", "--json", "nameWithOwner,isFork,isArchived,isPrivate")) if (r.isFork || r.isArchived || r.isPrivate) skip.add(r.nameWithOwner);
const can = fixable(alerts, { skip });
for (const a of alerts.filter((x) => sharedSource(x) && !skip.has(x.repository.full_name))) log(`- ${a.repository.full_name}: alert #${a.number} is in a copy of a shared file, fix templates/shared/${sharedSource(a)} in gel`);
log(`Open code-scanning alerts on the default branches:\n\n${overview(alerts, can).join("\n")}\n`);

const work = groups(can).filter((g) => !ONLY || g.repo === ONLY);
const FIELDS = "url,number,isDraft,reviewDecision,reviews,mergeStateStatus,statusCheckRollup,headRefOid,headRefName,potentialMergeCommit";
const openPrs = (repo) => json("pr", "list", "-R", repo, "--state", "open", "--limit", "100", "--json", FIELDS).filter((p) => isAlertBranch(p.headRefName));
const open = new Map([...new Set(work.map((g) => g.repo))].flatMap((repo) => openPrs(repo).map((p) => [`${repo} ${p.headRefName}`, p])));
for (const [key, p] of open) {
  if (dry) continue;
  try {
    const pr = json("pr", "view", p.url, "--json", "isDraft,commits,statusCheckRollup,headRefOid");
    if (!looksOurs(pr)) continue;
    pr.pushes = json("api", pushesPath(key.split(" ")[0], p.headRefName));
    if (!rejectedFix(pr)) continue;
    gh("pr", "close", p.url, "--delete-branch", "--comment", "Closed by GEL: this repository's own checks reject the generated fix. GEL does not open it again. The alert stays open for a rule, a person or a dismissal.");
    open.delete(key); log(`- closed ${p.url}: the repository's checks reject the fix`);
  } catch (e) { log(`- ${p.url}: ${why(e)}`); }
}
const { allow } = budget({ max: Number(opt("max", 10)), wip: Number(opt("wip", 20)), open: open.size });
log(`${work.length} repository and rule pairs, ${open.size} pull requests open, may open ${allow} more.\n`);

async function suggestion(repo, number) {
  const at = `repos/${repo}/code-scanning/alerts/${number}/autofix`;
  let s;
  for (let i = 0; !s; i++) {
    try { s = json("api", "-X", "POST", at); } catch (e) {
      if (refusal(e?.stderr) !== "wait" || i >= 3 || Date.now() > DEADLINE) throw e;
      await sleep(65);
    }
  }
  for (let i = 0; i < 18 && s.status === "pending"; i++) { await sleep(5); s = json("api", at); }
  return s.status === "success";
}

const message = (g, ns) => `fix(security): change the code behind code-scanning alert ${ns.map((n) => `#${n}`).join(", ")}

Written by GitHub's autofix and checked by the GEL code-alerts job
(flisk-sh/gel scripts/alert-fix.mjs).

${CO_AUTHOR}
Signed-off-by: GEL autofix <noreply@flisk.sh>`;

async function openFix(g) {
  const base = json("api", `repos/${g.repo}`).default_branch;
  const ready = [];
  for (const a of g.alerts) if (await suggestion(g.repo, a.number)) ready.push(a.number);
  if (!ready.length) return "GitHub has no fix for it";
  const head = json("api", `repos/${g.repo}/git/ref/heads/${base}`).object.sha;
  // no pull request is open on this branch, so one of that name is the leftover of a closed or merged one
  try { gh("api", "-X", "DELETE", `repos/${g.repo}/git/refs/heads/${g.branch}`); } catch { /* there is none */ }
  gh("api", "-X", "POST", `repos/${g.repo}/git/refs`, "-f", `ref=refs/heads/${g.branch}`, "-f", `sha=${head}`);
  const drop = (reason) => { gh("api", "-X", "DELETE", `repos/${g.repo}/git/refs/heads/${g.branch}`); return reason; };
  const done = [];
  for (const n of ready) {
    // two fixes of one line cannot both be committed: the first one usually closes both alerts
    try { gh("api", "-X", "POST", `repos/${g.repo}/code-scanning/alerts/${n}/autofix/commits`, "-f", `target_ref=refs/heads/${g.branch}`, "-f", `message=${message(g, [n])}`); done.push(n); } catch (e) { log(`  one fix did not apply: ${why(e)}`); }
  }
  if (!done.length) return drop("no fix applied to today's code");
  const files = json("api", `repos/${g.repo}/compare/${head}...${g.branch}`).files ?? [];
  const no = refuse(files, g) ?? (g.safe && !editsFlagged(files, g) ? "it does not edit every line an alert names" : null);
  if (no) return drop(`the fix was refused: ${no}`);
  const ns = g.alerts.map((a) => `#${a.number}`).join(", ");
  const body = `Changes the code behind code-scanning alert ${ns} (see the Security tab).

GitHub's autofix wrote the change. GEL checked that it stays in the files the alert names, adds no dependency and is small. ${g.safe
    ? "It merges itself when every check is green and the scanner finds nothing on the changed lines."
    : "**This is a draft on purpose:** a fix of this kind can change what the program accepts. Check that ordinary input still works, then mark it ready. If the alert is a false alarm, close this and dismiss the alert."}

${readinessLines("a scanner fix", "the repository's own checks and the scanner's result on this pull request.")}

Opened by the [GEL code-alerts job](https://github.com/flisk-sh/gel/blob/main/scripts/alert-fix.mjs).`;
  const url = gh("pr", "create", "-R", g.repo, "--base", base, "--head", g.branch, "--title", `fix(security): change the code behind code-scanning alert ${ns}`, "--body", body, ...(g.safe ? [] : ["--draft"])).trim();
  open.set(`${g.repo} ${g.branch}`, { url, number: Number(url.split("/").pop()), isDraft: !g.safe });
  return null;
}

let opened = 0;
for (const g of work) {
  const key = `${g.repo} ${g.branch}`;
  if (open.has(key)) continue;
  if (opened >= allow || Date.now() > DEADLINE) { log(`- ${g.repo}: ${g.alerts.length} alert(s) wait for the next run`); continue; }
  if (turnedDown(g, json("pr", "list", "-R", g.repo, "--head", g.branch, "--state", "closed", "--json", "title,mergedAt"))) { log(`- ${g.repo}: ${g.alerts.length} alert(s) left, a fix was turned down before`); continue; }
  if (dry) { log(`- ${g.repo}: would ask for ${g.alerts.length} fix(es), ${g.safe ? "merges itself" : "draft"}`); opened++; continue; }
  try {
    const left = await openFix(g);
    if (left) log(`- ${g.repo}: ${g.alerts.length} alert(s) left, ${left}`);
    else { opened++; log(`- ${g.repo}: opened ${open.get(key).url}${g.safe ? "" : " (draft)"}`); }
  } catch (e) {
    if (refusal(e?.stderr) === "permission") { log("**Stopped:** this token may not ask for a fix. The flisk-gel App needs the repository permission \"Code scanning alerts: write\"."); process.exitCode = 1; break; }
    log(`- ${g.repo}: ${why(e)}`);
  }
}
log(`\n${opened} opened`);

const confirmed = (g, pr) => scannedClean(g, {
  shas: [pr.headRefOid, pr.potentialMergeCommit?.oid],
  analyses: json("api", `repos/${g.repo}/code-scanning/analyses?ref=refs/pull/${pr.number}/merge&tool_name=CodeQL&per_page=20`),
  open: json("api", `repos/${g.repo}/code-scanning/alerts?ref=refs/pull/${pr.number}/merge&tool_name=CodeQL&state=open&per_page=100`),
});
const waiting = new Map(work.filter((g) => g.safe && open.has(`${g.repo} ${g.branch}`)).map((g) => [g, ""]));
while (!dry && waiting.size) {
  for (const g of [...waiting.keys()]) {
    const { url } = open.get(`${g.repo} ${g.branch}`);
    try {
      const pr = json("pr", "view", url, "--json", FIELDS);
      pr.pushes = json("api", pushesPath(g.repo, pr.headRefName));
      const running = readWorkflowRuns((path) => json("api", path), g.repo, pr.headRefOid).some((r) => r.status !== "completed");
      const hold = holdMerge(pr, { running, fixed: !running && confirmed(g, pr) }) || (readOpen(gh, url) ? "a review comment is not resolved" : null);
      waiting.set(g, hold);
      if (hold) continue;
      gh("pr", "merge", url, "--squash", "--delete-branch", "--match-head-commit", pr.headRefOid);
      log(`- merged ${url}`); waiting.delete(g);
    } catch (e) { waiting.set(g, why(e)); }
  }
  if (!waiting.size || Date.now() > DEADLINE || [...waiting.values()].every((h) => h && h !== "checks running")) break;
  await sleep(45);
}
for (const [g, hold] of waiting) log(`- open ${open.get(`${g.repo} ${g.branch}`).url}: ${hold || "not looked at"}`);

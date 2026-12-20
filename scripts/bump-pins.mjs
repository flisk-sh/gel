#!/usr/bin/env node
// Moves the GEL pin in every repo of --org (default flisk-sh) to --sha (default: newest flisk-sh/gel main commit),
// one pull request per repo on the branch gel/bump-pin. Dry run unless --apply. --only a,b limits the repos.
// A repo already on the target, with no gel.yml, or archived is skipped. A second run moves the same branch and PR forward.
// Under "mode": "block", a guard that did not block at the old pin is listed in docs/gel.json as "report" (lib/bump-pin.mjs),
// so a bump turns on new guards as warnings and never turns CI red by itself; a person promotes them to block.
// Each bump PR gets auto-merge (squash) switched on, so it lands as soon as the repo's required checks pass; --no-automerge opts out.
// Every run also heals the open bump PRs: it turns on auto-merge where it is off and re-runs checks that were cancelled.
// --max N (default 25, "all" for no cap): one run opens or moves at most N PRs, then stops; the daily run and the next push continue.
// A repo whose bump PR is already on the target with auto-merge on is skipped and does not count against the cap.
// Where auto-merge cannot be turned on (a private repo on a plan without the feature), the PR is merged directly once every check is green.
// --wait: when the newest main commit's own checks are still running, wait for them (up to 20 minutes) instead of passing over it.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { bumpPin, pinsIn, reportNewGuards, callerInputs, guardNamesIn, parseMax, prAlreadyCurrent, canMergeGreen, autoMergeWithFallback, readsInputs } from "../lib/bump-pin.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const automerge = !argv.includes("--no-automerge");
const wait = argv.includes("--wait");
const org = opt("org") ?? "flisk-sh";
const only = opt("only")?.split(",");
const max = parseMax(opt("max"));
const BRANCH = "gel/bump-pin";
const PATH = ".github/workflows/gel.yml";
// The fix caller moves with it: left behind, a repo keeps running an old fixer and its bugs long after gel fixed them.
const FIX_PATH = ".github/workflows/gel-fix.yml";
// gh from a fixed install location, not whatever PATH finds first (GitHub runners have /usr/bin/gh); GH_BIN overrides
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
const gh = (...a) => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const api = (...a) => JSON.parse(gh("api", ...a) || "null");
const post = (path, body, method = "POST") => JSON.parse(execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }));

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
// never roll out a commit whose own tests failed or are still running: take the newest main commit where GEL's own checks
// (the selftest and GEL run on itself) passed. Other checks are not the gate: SonarCloud's main-branch analysis is red on every push.
const GATE = ["selftest", "gel / GEL guards"];
const verdict = (sha) => {
  const runs = api(`repos/flisk-sh/gel/commits/${sha}/check-runs?per_page=100`).check_runs ?? [];
  const bad = [];
  for (const name of GATE) {
    const c = runs.filter((r) => r.name === name).sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)))[0];
    if (!c || c.status !== "completed") return "pending";
    if (c.conclusion !== "success") bad.push(name);
  }
  return bad.length ? `red (${bad.join(", ")})` : "green";
};
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
let target = opt("sha");
if (!target && wait) {
  const head = api("repos/flisk-sh/gel/commits/main").sha;
  for (let i = 0; i < 40 && verdict(head) === "pending"; i++) { if (!i) console.log(`wait  ${head.slice(0, 7)} checks are still running`); sleep(30_000); }
}
if (target) { const v = verdict(target); if (v !== "green") { console.log(`stop  ${target.slice(0, 7)} is ${v} on flisk-sh/gel`); process.exit(1); } }
else {
  for (const c of api("repos/flisk-sh/gel/commits?sha=main&per_page=20")) {
    const v = verdict(c.sha);
    if (v === "green") { target = c.sha; break; }
    console.log(`pass over ${c.sha.slice(0, 7)}: ${v}`);
  }
  if (!target) { console.log("stop  none of the last 20 main commits is green"); process.exit(1); }
}
const short = target.slice(0, 7);
// what each gel commit runs: its GUARD_NAMES, and whether it already blocked guards gel.json does not list (acc34be)
const UNLISTED_BLOCKS = "acc34be";
const pinInfo = new Map();
const sourceAt = (path, sha) => Buffer.from(api(`repos/flisk-sh/gel/contents/${path}?ref=${sha}`).content, "base64").toString("utf8");
const guardsAt = (sha) => guardNamesIn(sourceAt("lib/guards.mjs", sha));
const infoAt = (sha) => {
  if (!pinInfo.has(sha)) {
    const st = api(`repos/flisk-sh/gel/compare/${UNLISTED_BLOCKS}...${sha}`).status;
    pinInfo.set(sha, { guards: guardsAt(sha), unlistedBlocks: st === "ahead" || st === "identical", readsInputs: readsInputs(sourceAt("lib/config.mjs", sha)) });
  }
  return pinInfo.get(sha);
};
const targetGuards = guardsAt(target);
// the newest release the target contains, for the `# vN` comment next to the pin
const version = api("repos/flisk-sh/gel/releases?per_page=30").filter((r) => !r.draft && !r.prerelease)
  .find((r) => ["ahead", "identical"].includes(api(`repos/flisk-sh/gel/compare/${r.tag_name}...${target}`).status))?.tag_name;
// repos that require DCO get a Signed-off-by line for the account the token belongs to
// An App installation token has no user (GET /user is refused): sign off for the App's bot account instead.
const me = process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user");
const signoff = `Signed-off-by: ${me.name || me.login} <${me.id}+${me.login}@users.noreply.github.com>`;
const title = `chore(gel): bump pin to ${short}`;
const bodyFor = (added) => `Moves the GEL pin in \`${PATH}\` (and \`${FIX_PATH}\`, where the repo has it) to [flisk-sh/gel@${short}](https://github.com/flisk-sh/gel/commit/${target}), the newest \`main\` commit, so CI runs the current guards. \`uses\` and \`gel_ref\` get the same SHA.\n\nOpened by \`scripts/bump-pins.mjs\` (the Bump GEL pins workflow in flisk-sh/gel). A later run moves this PR forward instead of opening another. If the GEL check fails here, it found something real in this repo: fix it rather than lowering a guard.${added.length ? `\n\nThis repo runs GEL in \`"mode": "block"\`, where every guard \`docs/gel.json\` does not list blocks. These guards did not block at the old pin, so they are listed as \`"report"\` and only warn: ${added.map((g) => `\`${g}\``).join(", ")}. Promote one to \`"block"\` once its findings here are fixed.` : ""}`;

// Squash auto-merge on a PR. A repo with "Allow auto-merge" off refuses ("Auto merge is not allowed"): turn the setting on once
// for that repo and retry. It only lets a PR merge itself after the repo's required checks pass. A private repo on a plan without
// the feature ignores the setting; that stays a manual merge. Returns "" on success, else the reason.
const settingTried = new Set();
// Auto-merge only waits for REQUIRED checks. In a repo whose default branch requires none, GitHub would merge the bump PR at
// once, before GEL or any other check has run. Those repos get no auto-merge request; the heal pass below merges their bump PR
// once every check on its head commit has finished green.
const requiredCache = new Map();
const requiredChecks = (repo, base) => {
  const key = `${repo}@${base}`;
  if (!requiredCache.has(key)) {
    const names = new Set();
    try { for (const r of api(`repos/${repo}/rules/branches/${base}`)) for (const c of r.parameters?.required_status_checks ?? []) names.add(c.context); } catch { /* no rulesets, or not on this plan */ }
    try { for (const c of api(`repos/${repo}/branches/${base}/protection/required_status_checks`).contexts ?? []) names.add(c); } catch { /* not protected */ }
    requiredCache.set(key, [...names]);
  }
  return requiredCache.get(key);
};
const checkRuns = (repo, sha) => api(`repos/${repo}/commits/${sha}/check-runs?per_page=100`).check_runs ?? [];
const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];
// Merge the bump PR now when every check on its head commit finished green and it has no conflict. True when it merged.
const mergeIfGreen = (prUrl, repo) => {
  const v = JSON.parse(gh("pr", "view", prUrl, "--json", "headRefOid,mergeStateStatus,reviewDecision"));
  if (!canMergeGreen(checkRuns(repo, v.headRefOid), v.mergeStateStatus, v.reviewDecision)) return false;
  gh("pr", "merge", prUrl, "--squash", "--delete-branch");
  return true;
};
// Squash auto-merge (autoMergeWithFallback in lib/bump-pin.mjs): the setting is turned on once and retried; where auto-merge is
// still refused, the PR is merged directly when green. Returns { outcome, err }.
const enableAutoMerge = (repo, prUrl) => autoMergeWithFallback({
  attempt: () => { try { gh("pr", "merge", prUrl, "--auto", "--squash"); return ""; } catch (e) { return firstLine(e); } },
  enableSetting: () => {
    if (settingTried.has(repo)) return;
    settingTried.add(repo);
    post(`repos/${repo}`, { allow_auto_merge: true }, "PATCH"); console.log(`set   ${repo} allow_auto_merge on`);
  },
  mergeGreen: () => mergeIfGreen(prUrl, repo),
});

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef"))
  .filter((r) => r.name !== "gel" && (!only || only.includes(r.name)));
const tally = { pr: 0, updated: 0, skip: 0, fail: 0, noAuto: 0, healedAuto: 0, rerun: 0, merged: 0, mergedNoAuto: 0, current: 0, capped: 0, unreadable: 0 };
const mergedNoAuto = [];
// what one enableAutoMerge call came to, for the log and the tally; returns true when the PR now merges itself or is merged
const settle = (repo, { outcome, err }, existing) => {
  if (outcome === "merged-green") { tally.mergedNoAuto++; mergedNoAuto.push(repo); console.log(`merge ${repo} (auto-merge unavailable, every check green)`); }
  else if (outcome === "manual") { tally.noAuto++; console.log(`manual ${repo} auto-merge not on, not mergeable yet: ${err}`); }
  else { if (existing) tally.healedAuto++; console.log(`auto  ${repo}${existing ? " (existing PR)" : ""} merges when its checks pass`); }
};
let touched = 0; // PRs opened or moved this run, against --max

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const base = r.defaultBranchRef?.name;
    if (!base) { tally.skip++; continue; }
    let file;
    try { file = api(`repos/${repo}/contents/${PATH}?ref=${base}`); } catch { tally.skip++; continue; }
    const text = Buffer.from(file.content, "base64").toString("utf8");
    const pins = pinsIn(text);
    // "not found" means the repo has no fix caller; any other error must not silently leave it behind
    let fixText = null;
    try { fixText = Buffer.from(api(`repos/${repo}/contents/${FIX_PATH}?ref=${base}`).content, "base64").toString("utf8"); } catch (e) { if (!/404|Not Found/.test(String(e.stderr ?? e.message))) throw e; }
    const fixPins = fixText === null ? [] : pinsIn(fixText);
    const allPins = [...new Set([...pins, ...fixPins])];
    if (!pins.length || (allPins.length === 1 && allPins[0] === target)) { tally.skip++; console.log(`skip  ${repo} (${pins.length ? "on target" : "no pin"})`); continue; }
    const next = bumpPin(text, target, version);
    const fixNext = fixPins.length ? bumpPin(fixText, target, version) : null;
    let cfgFile = null;
    // only "not found" means there is no file; any other error must not end in a fresh file over the repo's own
    try { cfgFile = api(`repos/${repo}/contents/docs/gel.json?ref=${base}`); } catch (e) { if (!/404|Not Found/.test(String(e.stderr ?? e.message))) throw e; }
    const cfgText = cfgFile ? Buffer.from(cfgFile.content, "base64").toString("utf8") : null;
    const cfgNext = reportNewGuards(cfgText, targetGuards, pins.map(infoAt), callerInputs(text));
    const note = cfgNext ? ` (+report: ${cfgNext.added.join(", ")})` : "";
    // a bump PR already on the target with auto-merge on needs nothing: no commit, no API calls, no place under --max
    if (apply) {
      const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url,autoMergeRequest"));
      if (pr) {
        let onBranch = [];
        try {
          const pinsAt = (path) => pinsIn(Buffer.from(api(`repos/${repo}/contents/${path}?ref=${BRANCH}`).content, "base64").toString("utf8"));
          onBranch = [...new Set([...pinsAt(PATH), ...(fixNext === null ? [] : pinsAt(FIX_PATH))])];
        } catch { /* branch unreadable: treat as stale */ }
        if (prAlreadyCurrent({ pins: onBranch, autoMergeRequest: pr.autoMergeRequest }, target, automerge && requiredChecks(repo, base).length > 0)) { tally.current++; console.log(`skip  ${repo} (bump PR already on target, auto-merge on)`); continue; }
      }
    }
    touched++;
    if (!apply) { console.log(`would ${repo} ${allPins.map((p) => p.slice(0, 7)).join("+")} -> ${short}${note}`); continue; }

    // One commit on top of the default branch with every changed file, then the branch is pointed at it in one step.
    // The branch never sits on the default branch itself: GitHub closes a PR whose branch has no commits left.
    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const files = [[PATH, next], ...(fixNext === null ? [] : [[FIX_PATH, fixNext]]), ...(cfgNext ? [["docs/gel.json", cfgNext.text]] : [])];
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: files.map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) }).sha;
    const message = `${title}${cfgNext ? `\n\nLists guards that did not block at the old pin as "report": ${cfgNext.added.join(", ")}.` : ""}\n\n${signoff}`;
    const commit = post(`repos/${repo}/git/commits`, { message, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    const body = bodyFor(cfgNext?.added ?? []);

    const open = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url"));
    if (open.length) {
      gh("pr", "edit", open[0].url, "--title", title, "--body", body);
      tally.updated++; console.log(`moved ${repo} ${open[0].url}`);
    } else {
      const url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", body).trim();
      tally.pr++; console.log(`pr    ${repo} ${url}`);
    }
    if (automerge && !requiredChecks(repo, base).length) console.log(`wait  ${repo} requires no checks: merged by a later run once its checks are green`);
    else if (automerge) {
      const prUrl = open.length ? open[0].url : gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url", "--jq", ".[0].url").trim();
      settle(repo, enableAutoMerge(repo, prUrl), false);
    }
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${String(e.stderr ?? e.message).split("\n")[0]}`); }
}

// Heal every open bump PR, new or old: one opened by an earlier run (or a script version without auto-merge) gets auto-merge
// now, and a check that was cancelled (not failed) on its head commit, which a busy org does to queued runs and which blocks
// auto-merge for good, is re-run. A failed check is left alone: that is a real finding for the repo.
if (apply && automerge) {
  const open = JSON.parse(gh("search", "prs", "--owner", org, "--head", BRANCH, "--state", "open", "--limit", "300", "--json", "url,repository,number"));
  for (const pr of open) {
    const repo = pr.repository.nameWithOwner;
    if (only && !only.includes(repo.split("/")[1])) continue;
    try {
      const v = JSON.parse(gh("pr", "view", String(pr.number), "-R", repo, "--json", "autoMergeRequest,headRefOid,mergeStateStatus,baseRefName,reviewDecision"));
      if (!requiredChecks(repo, v.baseRefName).length) {
        if (canMergeGreen(checkRuns(repo, v.headRefOid), v.mergeStateStatus, v.reviewDecision)) {
          try { gh("pr", "merge", pr.url, "--squash", "--delete-branch"); tally.merged++; console.log(`merge ${repo} (no required checks, all green)`); }
          catch (e) { console.log(`manual ${repo} merge refused: ${firstLine(e)}`); }
        }
      } else if (!v.autoMergeRequest && v.mergeStateStatus !== "DIRTY") {
        settle(repo, enableAutoMerge(repo, pr.url), true);
      }
      const runs = api(`repos/${repo}/actions/runs?head_sha=${v.headRefOid}&per_page=50`).workflow_runs ?? [];
      for (const r of runs.filter((x) => x.conclusion === "cancelled")) {
        try { gh("run", "rerun", String(r.id), "-R", repo); tally.rerun++; console.log(`rerun ${repo} ${r.name}`); } catch { /* not re-runnable: leave it */ }
      }
    } catch (e) {
      const msg = String(e.stderr ?? e.message).split("\n")[0];
      // the token is not allowed to read checks in some private repos: not a failure of the bump, the PR is merged by hand
      if (/Resource not accessible by personal access token/.test(msg)) { tally.unreadable++; console.log(`manual ${repo} token cannot read its checks: merge by hand`); }
      else { tally.fail++; console.log(`FAIL  ${repo} heal: ${msg}`); }
    }
  }
}
if (mergedNoAuto.length) console.log(`\nMerged directly where auto-merge is unavailable (${mergedNoAuto.length}):\n${mergedNoAuto.map((x) => `  ${x}`).join("\n")}`);
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos not looked at this run; the next run continues (use --max all for no cap)`);
console.log(`\ntarget ${short}: ${tally.pr} opened, ${tally.updated} moved, ${tally.skip} skipped, ${tally.current} bump PRs already current, ${tally.capped} left for the next run, ${tally.fail} failed, ${tally.noAuto} without auto-merge, ${tally.healedAuto} existing PRs given auto-merge, ${tally.mergedNoAuto} merged green without auto-merge, ${tally.rerun} cancelled runs re-run, ${tally.merged} merged green (no required checks), ${tally.unreadable} with checks the token cannot read${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);

#!/usr/bin/env node
// Moves the GEL pin in every repo of --org (default flisk-sh) to --sha (default: newest flisk-sh/gel main commit),
// one pull request per repo on the branch gel/bump-pin. Dry run unless --apply. --only a,b limits the repos.
// A repo already on the target, with no gel.yml, or archived is skipped. A second run moves the same branch and PR forward.
// Under "mode": "block", a guard that did not block at the old pin is listed in docs/gel.json as "report" (lib/bump-pin.mjs),
// so a bump turns on new guards as warnings and never turns CI red by itself; a person promotes them to block.
// GEL's merge job (lib/merge-green.mjs) merges each bump PR once every check on it passed. Every run also heals the open
// bump PRs: it takes off auto-merge an earlier run armed and re-runs checks that were cancelled.
// A PR with a commit this job did not make is left alone. A repo whose bump PR is already on the target is skipped.
// --max N (default 25, "all" for no cap): one run opens or moves at most N PRs, then stops; the next run continues.
// --wait: when the newest main commit's own checks are still running, wait for them (up to 20 minutes) instead of passing over it.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { run as sharedCi } from "../guards/shared-ci/index.mjs";
import { heldBySharedCi, bumpPin, pinsIn, reportNewGuards, callerInputs, guardNamesIn, parseMax, prAlreadyCurrent, readsInputs } from "../lib/bump-pin.mjs";
import { heldByHand, disarm, fleetCarrying, yieldToFleet } from "../lib/fleet-pr.mjs";
import { signoffFor } from "../lib/credit.mjs";
import { copyPaths, refreshedCopy } from "../lib/shared-files.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const wait = argv.includes("--wait");
const org = opt("org") ?? "flisk-sh";
const only = opt("only")?.split(",");
const max = parseMax(opt("max"));
const BRANCH = "gel/bump-pin";
const PATH = ".github/workflows/gel.yml";
// The other callers move with it: left behind, a repo keeps running an old fixer or an old endowment measure and their bugs
// long after gel fixed them.
const EXTRA_PATHS = [".github/workflows/gel-fix.yml", ".github/workflows/endowment.yml"];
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
// the shared sources (templates/shared) at the target: a repo's marked copy of one moves with the pin (guards/shared-files)
const sharedAt = Object.fromEntries((api(`repos/flisk-sh/gel/git/trees/${target}?recursive=1`).tree ?? [])
  .filter((e) => e.type === "blob" && e.path.startsWith("templates/shared/"))
  .map((e) => [e.path.slice("templates/shared/".length), sourceAt(e.path, target)]));
// [path, new text] for each marked copy in the repo that is not the target's source yet
function copyUpdates(repo, base) {
  const t = api(`repos/${repo}/git/trees/${base}?recursive=1`);
  if (t.truncated) console.log(`warn  ${repo} file list is truncated: a shared copy may be missed`);
  const out = [];
  for (const path of copyPaths((t.tree ?? []).filter((e) => e.type === "blob").map((e) => e.path), sharedAt)) {
    const next = refreshedCopy(Buffer.from(api(`repos/${repo}/contents/${path}?ref=${base}`).content, "base64").toString("utf8"), sharedAt);
    if (next) out.push([path, next]);
  }
  return out;
}
// the newest release the target contains, for the `# vN` comment next to the pin
const version = api("repos/flisk-sh/gel/releases?per_page=30").filter((r) => !r.draft && !r.prerelease)
  .find((r) => ["ahead", "identical"].includes(api(`repos/flisk-sh/gel/compare/${r.tag_name}...${target}`).status))?.tag_name;
// repos that require DCO get a Signed-off-by line for the account the token belongs to
// An App installation token has no user (GET /user is refused): sign off for the App's bot account instead.
const me = process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user");
const signoff = signoffFor(me);
const title = `chore(gel): bump pin to ${short}`;
const TITLE_RE = /^chore\(gel\): bump pin to [0-9a-f]+$/;
const bodyFor = (added, copies = []) => `Moves the GEL pin in \`${PATH}\` (and ${EXTRA_PATHS.map((p) => `\`${p}\``).join(", ")}, where the repo has them) to [flisk-sh/gel@${short}](https://github.com/flisk-sh/gel/commit/${target}), the newest \`main\` commit, so CI runs the current guards. \`uses\` and \`gel_ref\` get the same SHA.\n\nOpened by \`scripts/bump-pins.mjs\` (the Bump GEL pins workflow in flisk-sh/gel). A later run moves this PR forward instead of opening another. If the GEL check fails here, it found something real in this repo: fix it rather than lowering a guard.${copies.length ? `\n\nThe shared file${copies.length > 1 ? "s" : ""} ${copies.map((p) => `\`${p}\``).join(", ")} ${copies.length > 1 ? "are copies" : "is a copy"} of a source in GEL (\`templates/shared\`) that changed: ${copies.length > 1 ? "they are" : "it is"} brought over in this PR (the same as \`gel fix shared-files\`), so the \`shared-files\` guard does not find ${copies.length > 1 ? "them" : "it"} stale.` : ""}${added.length ? `\n\nThis repo runs GEL in \`"mode": "block"\`, where every guard \`docs/gel.json\` does not list blocks. These guards did not block at the old pin, so they are listed as \`"report"\` and only warn: ${added.map((g) => `\`${g}\``).join(", ")}. Promote one to \`"block"\` once its findings here are fixed.` : ""}`;

const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef"))
  .filter((r) => r.name !== "gel" && (!only || only.includes(r.name)));
const tally = { fleet: 0, pr: 0, updated: 0, skip: 0, fail: 0, disarmed: 0, rerun: 0, current: 0, held: 0, capped: 0, unreadable: 0 };
let touched = 0; // PRs opened or moved this run, against --max

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const base = r.defaultBranchRef?.name;
    if (!base) { tally.skip++; continue; }
    // the Fleet job (scripts/fleet.mjs) carries the pin on gel/fleet: this job leaves the repo to it
    const fleetUrl = fleetCarrying(gh, api, repo, TITLE_RE);
    if (fleetUrl) { yieldToFleet({ gh, api, repo, branch: BRANCH, fleetUrl, login: me.login, title: TITLE_RE, apply }); tally.fleet++; continue; }
    let file;
    try { file = api(`repos/${repo}/contents/${PATH}?ref=${base}`); } catch { tally.skip++; continue; }
    const text = Buffer.from(file.content, "base64").toString("utf8");
    const pins = pinsIn(text);
    // "not found" means the repo has no such caller; any other error must not silently leave it behind
    const extras = [];
    for (const path of EXTRA_PATHS) {
      let extra;
      try { extra = Buffer.from(api(`repos/${repo}/contents/${path}?ref=${base}`).content, "base64").toString("utf8"); } catch (e) { if (!/404|Not Found/.test(String(e.stderr ?? e.message))) throw e; continue; }
      if (pinsIn(extra).length) extras.push({ path, pins: pinsIn(extra), next: bumpPin(extra, target, version) });
    }
    const allPins = [...new Set([...pins, ...extras.flatMap((x) => x.pins)])];
    if (!pins.length || (allPins.length === 1 && allPins[0] === target)) { tally.skip++; console.log(`skip  ${repo} (${pins.length ? "on target" : "no pin"})`); continue; }
    const next = bumpPin(text, target, version);
    let cfgFile = null;
    // only "not found" means there is no file; any other error must not end in a fresh file over the repo's own
    try { cfgFile = api(`repos/${repo}/contents/docs/gel.json?ref=${base}`); } catch (e) { if (!/404|Not Found/.test(String(e.stderr ?? e.message))) throw e; }
    const cfgText = cfgFile ? Buffer.from(cfgFile.content, "base64").toString("utf8") : null;
    // ADR-0009: a repo with its own deploy or release workflow cannot take the pin until it uses the shared CI.
    const workflows = (() => { try { return api(`repos/${repo}/contents/.github/workflows?ref=${base}`).filter((f) => /\.ya?ml$/.test(f.name)).map((f) => f.path); } catch { return []; } })();
    const sharedFindings = (await sharedCi({ files: workflows, read: async (p) => { try { return Buffer.from(api(`repos/${repo}/contents/${p}?ref=${base}`).content, "base64").toString("utf8"); } catch { return null; } }, ctx: { repo } })).findings;
    if (heldBySharedCi(sharedFindings, cfgText)) { tally.skip++; console.log(`skip  ${repo} (own deploy or release workflow: ${sharedFindings[0].file}, shared-ci would block the new pin)`); continue; }
    const cfgNext = reportNewGuards(cfgText, targetGuards, pins.map(infoAt), callerInputs(text));
    const copies = Object.keys(sharedAt).length ? copyUpdates(repo, base) : [];
    const note = `${cfgNext ? ` (+report: ${cfgNext.added.join(", ")})` : ""}${copies.length ? ` (+shared copies: ${copies.map(([p]) => p).join(", ")})` : ""}`;
    // a bump PR already on the target needs nothing: no commit, no API calls, no place under --max
    if (apply) {
      const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url"));
      if (pr) {
        let onBranch = [];
        try {
          const pinsAt = (path) => pinsIn(Buffer.from(api(`repos/${repo}/contents/${path}?ref=${BRANCH}`).content, "base64").toString("utf8"));
          onBranch = [...new Set([PATH, ...extras.map((x) => x.path)].flatMap(pinsAt))];
        } catch { /* branch unreadable: treat as stale */ }
        if (prAlreadyCurrent({ pins: onBranch }, target, false)) { tally.current++; console.log(`skip  ${repo} (bump PR already on target)`); continue; }
        if (heldByHand(api, repo, pr.url, me.login, TITLE_RE)) { tally.held++; console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); continue; }
      }
    }
    touched++;
    if (!apply) { console.log(`would ${repo} ${allPins.map((p) => p.slice(0, 7)).join("+")} -> ${short}${note}`); continue; }

    // One commit on top of the default branch with every changed file, then the branch is pointed at it in one step.
    // The branch never sits on the default branch itself: GitHub closes a PR whose branch has no commits left.
    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const files = [[PATH, next], ...extras.map((x) => [x.path, x.next]), ...(cfgNext ? [["docs/gel.json", cfgNext.text]] : []), ...copies];
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: files.map(([path, content]) => ({ path, mode: "100644", type: "blob", content })) }).sha;
    const message = `${title}${copies.length ? `\n\nBrings the shared file${copies.length > 1 ? "s" : ""} ${copies.map(([p]) => p).join(", ")} to GEL's current source.` : ""}${cfgNext ? `\n\nLists guards that did not block at the old pin as "report": ${cfgNext.added.join(", ")}.` : ""}\n\n${signoff}`;
    const commit = post(`repos/${repo}/git/commits`, { message, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    const body = bodyFor(cfgNext?.added ?? [], copies.map(([p]) => p));

    const open = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url"));
    if (open.length) {
      gh("pr", "edit", open[0].url, "--title", title, "--body", body);
      tally.updated++; console.log(`moved ${repo} ${open[0].url}`);
    } else {
      const url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", body).trim();
      tally.pr++; console.log(`pr    ${repo} ${url}`);
    }
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${String(e.stderr ?? e.message).split("\n")[0]}`); }
}

// Heal every open bump PR: one an earlier run armed with auto-merge loses it, and a check that was cancelled (not failed)
// on its head commit, which a busy org does to queued runs and which holds the merge for good, is re-run.
if (apply) {
  const open = JSON.parse(gh("search", "prs", "--owner", org, "--head", BRANCH, "--state", "open", "--limit", "300", "--json", "url,repository,number"));
  for (const pr of open) {
    const repo = pr.repository.nameWithOwner;
    if (only && !only.includes(repo.split("/")[1])) continue;
    try {
      const v = JSON.parse(gh("pr", "view", String(pr.number), "-R", repo, "--json", "autoMergeRequest,headRefOid"));
      if (v.autoMergeRequest) { disarm(gh, pr.url); tally.disarmed++; console.log(`off   ${repo} auto-merge, the merge job merges it`); }
      const runs = api(`repos/${repo}/actions/runs?head_sha=${v.headRefOid}&per_page=50`).workflow_runs ?? [];
      for (const r of runs.filter((x) => x.conclusion === "cancelled")) {
        try { gh("run", "rerun", String(r.id), "-R", repo); tally.rerun++; console.log(`rerun ${repo} ${r.name}`); } catch { /* not re-runnable: leave it */ }
      }
    } catch (e) {
      const msg = String(e.stderr ?? e.message).split("\n")[0];
      // the token is not allowed to read workflow runs in some private repos: not a failure of the bump
      if (/Resource not accessible by personal access token/.test(msg)) { tally.unreadable++; console.log(`warn  ${repo} token cannot read its workflow runs`); }
      else { tally.fail++; console.log(`FAIL  ${repo} heal: ${msg}`); }
    }
  }
}
if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos not looked at this run; the next run continues (use --max all for no cap)`);
console.log(`\ntarget ${short}: ${tally.fleet} left to gel/fleet, ${tally.pr} opened, ${tally.updated} moved, ${tally.skip} skipped, ${tally.current} bump PRs already current, ${tally.held} left with hand commits, ${tally.capped} left for the next run, ${tally.fail} failed, ${tally.disarmed} auto-merges taken off, ${tally.rerun} cancelled runs re-run, ${tally.unreadable} with runs the token cannot read${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);

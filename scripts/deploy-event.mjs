#!/usr/bin/env node
// Makes every deploy workflow in --org (default flisk-sh) run when flisk-sh/secrets stores a new CLOUDFLARE_API_TOKEN.
// After it stores one, the rotator sends the repo repository_dispatch deploy-token-rotated and waits for the deploy; a red
// deploy turns the rotation red (flisk-sh/secrets ADR-0028). A workflow without the event proves nothing, so this adds it:
// one PR per repo on the branch gel/deploy-event, with every deploy workflow in it. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// The text change is lib/deploy-event.mjs. Each PR gets squash auto-merge, or is merged by a later run once every check is
// green (lib/fleet-pr.mjs).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { ensureDeployEvent, skipReason, testsEventInShell, EVENT } from "../lib/deploy-event.mjs";
import { parseMax } from "../lib/bump-pin.mjs";
import { makeSettle } from "../lib/fleet-pr.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const org = opt("org") ?? "flisk-sh";
const only = opt("only")?.split(",").filter(Boolean);
const max = parseMax(opt("max"));
const BRANCH = "gel/deploy-event";
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
const gh = (...a) => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const api = (...a) => JSON.parse(gh("api", ...a) || "null");
const post = (path, body, method = "POST") => JSON.parse(execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }));
const firstLine = (e) => String(e.stderr ?? e.message).split("\n")[0];
const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
const read = (repo, path, ref) => {
  try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); }
  catch (e) { if (notFound(e)) return null; throw e; } // only "not found" means no file: never write over one we could not read
};
const workflows = (repo, ref) => {
  try { return api(`repos/${repo}/contents/.github/workflows?ref=${ref}`).filter((f) => f.type === "file" && /\.ya?ml$/.test(f.name)).map((f) => f.path); }
  catch (e) { if (notFound(e)) return []; throw e; }
};

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }

const me = apply ? (process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user")) : null;
const signoff = me ? `Signed-off-by: ${me.name || me.login} <${me.id}+${me.login}@users.noreply.github.com>` : "";
const title = "ci(gel): deploy when flisk-sh/secrets stores a new token";
const bodyFor = (paths, shell) => `After it stores a new \`CLOUDFLARE_API_TOKEN\`, flisk-sh/secrets sends this repo \`repository_dispatch\` \`${EVENT}\` and waits for the deploy. A red deploy turns the rotation red, so a token with a missing permission shows up within minutes instead of at the next push ([ADR-0028](https://github.com/flisk-sh/secrets/blob/main/docs/adr/0028-a-new-token-starts-its-deploy.md)).\n\nIn ${paths.map((p) => `\`${p}\``).join(", ")}:\n\n- \`repository_dispatch: types: [${EVENT}]\` at the end of \`on:\`.\n- The event deploys the way a manual run does: each \`github.event_name == 'workflow_dispatch'\` condition also accepts it (\`'push'\` where there is no manual run).${shell.length ? `\n- Left as they are: the shell tests of the event name in ${shell.map((p) => `\`${p}\``).join(", ")}. The event takes the path a push takes there, never the one of a manual run.` : ""}\n\nOpened by \`scripts/deploy-event.mjs\` (the Ensure deploy event workflow in flisk-sh/gel), which runs daily on every repo. A later run moves this PR forward instead of opening another.`;

const tally = { pr: 0, moved: 0, done: 0, none: 0, auto: 0, merged: 0, waiting: 0, manual: 0, capped: 0, fail: 0 };
const settle = makeSettle({ gh, api, post, firstLine, tally });

const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "name,defaultBranchRef,isFork"))
  .filter((r) => r.defaultBranchRef?.name && !r.isFork && (!only || only.includes(r.name)));
let touched = 0;

for (const r of repos) {
  const repo = `${org}/${r.name}`;
  const base = r.defaultBranchRef.name;
  if (touched >= max) { tally.capped++; continue; }
  try {
    const changes = [];
    const shell = [];
    let deploys = 0;
    for (const path of workflows(repo, base)) {
      const text = read(repo, path, base);
      if (text == null || skipReason(text)) continue;
      deploys++;
      const next = ensureDeployEvent(text);
      if (next == null) continue;
      changes.push({ path, content: next });
      if (testsEventInShell(text)) shell.push(path);
    }
    if (!deploys) { tally.none++; continue; }
    const [pr] = apply ? JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url")) : [];
    if (!changes.length) {
      if (pr) { gh("pr", "close", pr.url, "--delete-branch", "--comment", `Every deploy workflow on ${base} already runs on ${EVENT}.`); console.log(`close ${repo} ${pr.url} (already done)`); }
      tally.done++; continue;
    }
    // a PR whose branch already holds these exact files only needs merging
    if (pr && changes.every((c) => read(repo, c.path, BRANCH) === c.content)) { console.log(`have  ${repo} ${pr.url}`); settle(repo, base, pr.url); continue; }
    touched++;
    if (!apply) { console.log(`would ${repo} ${changes.map((c) => c.path).join(", ")}${shell.length ? ` (shell event tests kept in ${shell.join(", ")})` : ""}`); continue; }

    const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
    const baseTree = api(`repos/${repo}/git/commits/${head}`).tree.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: baseTree, tree: changes.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    const paths = changes.map((c) => c.path);
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", bodyFor(paths, shell)); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", base, "--head", BRANCH, "--title", title, "--body", bodyFor(paths, shell)).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, base, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
}

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\n${EVENT}: ${tally.pr} opened, ${tally.moved} moved, ${tally.done} already done, ${tally.none} without a deploy workflow, ${tally.auto} on auto-merge, ${tally.merged} merged, ${tally.waiting} waiting for green, ${tally.manual} manual, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);

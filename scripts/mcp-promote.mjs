// Daily, for every repo that declares "mcp_server" in docs/gel.json:
//  1. keep its committed probe fresh (a PR with a new docs/bench/mcp-probe.json two days before it goes stale), so a
//     blocking guard never turns a repo red only because time passed;
//  2. once the guard has been clean for a week (lib/mcp-promote.mjs), open a PR that makes it block.
// Both PRs merge themselves once their checks pass. A promotion is proposed once: a person who closes or undoes it
// keeps their choice. Kill switch: GEL_PAUSE=1.
//
//   node scripts/mcp-promote.mjs [--repo owner/name] [--dry-run]
// GH_TOKEN writes to the repos (the flisk-gel App); ISSUES_TOKEN files alarms in the repo that runs this.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isPaused } from "../lib/brakes.mjs";
import { loadGuard } from "../lib/guards.mjs";
import { loadConfig } from "../lib/config.mjs";
import { walk } from "../lib/fs.mjs";
import { matchAny } from "../lib/glob.mjs";
import { probe } from "../lib/mcp-probe.mjs";
import { makeSettle, batchCarrying } from "../lib/org-pr.mjs";
import { TITLE as PROBE_TITLE } from "../lib/batch/mcp-probe.mjs";
import { findIssue, raise, resolve, revertTitle, stuckTitle } from "../lib/stuck.mjs";
import { GUARD, CLEAN_DAYS, effectiveLevel, promotedConfig, findingsIn, cleanWeek, probeNeedsRefresh } from "../lib/mcp-promote.mjs";
import { CO_AUTHOR } from "../lib/credit.mjs";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const dry = args.includes("--dry-run") || !process.env.GH_TOKEN;
const HOME = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
const PROMOTE = "gel/promote-mcp-server";
const REFRESH = "gel/refresh-mcp-probe";
const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 27, ...o });
const gh = (...a) => sh("gh", a);
const api = (path) => JSON.parse(gh("api", path));
const post = (path, body, method = "POST") => JSON.parse(sh("gh", ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), stdio: ["pipe", "pipe", "pipe"] }) || "{}");
const issuesGh = (a) => sh("gh", a, { env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const firstLine = (e) => String(e?.stderr ?? e?.message ?? e).split("\n")[0];
const settle = makeSettle({ gh, tally: { waiting: 0 }, log });

/** The parsed gel-records of the default branch, newest first, back to the first one older than the window. */
function records(repo, branch, dir) {
  const out = [];
  const edge = Date.now() - CLEAN_DAYS * 86_400_000;
  for (let page = 1; page <= 10; page++) {
    const { artifacts } = api(`repos/${repo}/actions/artifacts?name=gel-record&per_page=100&page=${page}`);
    for (const a of artifacts) {
      if (a.expired || a.workflow_run?.head_branch !== branch) continue;
      const zip = join(dir, `${a.id}.zip`);
      const get = (token) => sh("gh", ["api", `repos/${repo}/actions/artifacts/${a.id}/zip`], { encoding: "buffer", env: { ...process.env, GH_TOKEN: token } });
      let bytes;
      try { bytes = get(process.env.GH_TOKEN); } catch { bytes = get(process.env.ISSUES_TOKEN || process.env.GH_TOKEN); }
      writeFileSync(zip, bytes);
      const at = join(dir, String(a.id));
      sh("unzip", ["-q", "-o", zip, "-d", at]);
      for (const f of readdirSync(at)) for (const line of readFileSync(join(at, f), "utf8").split("\n").filter(Boolean)) out.push(JSON.parse(line));
      // a finding ends the streak, and a record older than the window proves it: no need to read further back
      const last = out.at(-1);
      if (findingsIn(last) > 0 || (findingsIn(last) === 0 && Date.parse(last.ts) <= edge)) return out;
    }
    if (artifacts.length < 100) break;
  }
  return out;
}

async function guardNow(repo, dir) {
  const root = join(dir, "tree");
  sh("git", ["clone", "-q", "--depth", "1", `https://github.com/${repo}.git`, root]);
  const cfg = loadConfig(root, {});
  const files = walk(root).filter((f) => !matchAny(cfg.ignore, f));
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  return (await (await loadGuard(GUARD)).run({ root, files, read, ctx: {}, cfg, changes: null, readBase: null })).findings;
}

/** One file on a fresh branch from the default branch, as a PR that merges itself once checks pass. */
function openPr(repo, base, branch, path, content, title, body) {
  const head = api(`repos/${repo}/git/ref/heads/${base}`).object.sha;
  try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: head }); } catch { post(`repos/${repo}/git/refs/heads/${branch}`, { sha: head, force: true }, "PATCH"); }
  let sha;
  try { sha = api(`repos/${repo}/contents/${path}?ref=${branch}`).sha; } catch { sha = undefined; }
  const author = process.env.GEL_BOT_LOGIN || "GEL";
  post(`repos/${repo}/contents/${path}`, { message: `${title}\n\nSigned-off-by: ${author} <noreply@flisk.sh>\n${CO_AUTHOR}`, branch, content: Buffer.from(content).toString("base64"), ...(sha && { sha }) }, "PUT");
  const url = gh("pr", "create", "-R", repo, "--base", base, "--head", branch, "--title", title, "--body", body).trim();
  log(`  opened ${url}`);
  settle(repo, base, url);
}

const prs = (repo, branch) => JSON.parse(gh("pr", "list", "-R", repo, "--head", branch, "--state", "all", "--json", "url,state,baseRefName"));

async function one(repo) {
  const base = api(`repos/${repo}`).default_branch;
  const fileAt = (path) => { try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${base}`).content, "base64").toString("utf8"); } catch (e) { if (/HTTP 404/.test(e.stderr ?? "")) return null; throw e; } };
  const raw = fileAt("docs/gel.json");
  if (!raw) return;
  const cfg = JSON.parse(raw);
  const url = cfg.mcp_server?.url;
  if (!url || effectiveLevel(cfg) === "off") return;
  log(`- ${repo}: ${GUARD} is ${effectiveLevel(cfg)}`);

  const resultFile = cfg.mcp_server.result ?? "docs/bench/mcp-probe.json";
  const open = (branch) => prs(repo, branch).find((p) => p.state === "OPEN");
  if (open(REFRESH)) settle(repo, base, open(REFRESH).url);
  // the batch job (scripts/batch.mjs) carries the refresh on gel/batch
  else if (batchCarrying(gh, api, repo, PROBE_TITLE)) log("  gel/batch carries the probe refresh");
  else if (probeNeedsRefresh(fileAt(resultFile), cfg) && !open("gel/fix-mcp-server")) {
    const result = await probe({ url });
    if (!result.ok) log(`  the live probe fails, not committed (the nightly fix looks at it)`);
    else if (dry) log(`  would refresh ${resultFile}`);
    else openPr(repo, base, REFRESH, resultFile, JSON.stringify(result, null, 2) + "\n", "chore(gel): refresh the MCP probe", `The committed probe of ${url} was missing or close to stale. Every step passes. Opened by [scripts/mcp-promote.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/mcp-promote.mjs).`);
  }

  if (effectiveLevel(cfg) !== "report") return;
  const before = prs(repo, PROMOTE);
  if (before.some((p) => p.state === "OPEN")) { settle(repo, base, before.find((p) => p.state === "OPEN").url); return; }
  if (before.length) { log("  promotion was proposed before: the level is now a person's choice"); return; }
  if (findIssue(issuesGh, HOME, stuckTitle(GUARD, repo))) { log("  not promoted: GEL is stuck on a fix here"); return; }
  const reverts = JSON.parse(issuesGh(["issue", "list", "-R", HOME, "--state", "all", "--search", `"${revertTitle(repo)}:" in:title created:>=${new Date(Date.now() - CLEAN_DAYS * 86_400_000).toISOString().slice(0, 10)}`, "--json", "title"]));
  if (reverts.some((i) => i.title.startsWith(`${revertTitle(repo)}:`))) { log("  not promoted: a fix was reverted here this week"); return; }

  const dir = mkdtempSync(join(tmpdir(), "gel-mcp-promote-"));
  try {
    const week = cleanWeek(records(repo, base, dir));
    if (!week.clean) { log(`  not yet: ${week.why}`); return; }
    const findings = await guardNow(repo, dir);
    if (findings.length) { log(`  not promoted: the guard finds ${findings.length} on today's tree`); return; }
    // the pinned GEL must know "enforce", or the promotion would change nothing
    const next = promotedConfig(cfg);
    if (next.enforce) {
      const pin = fileAt(".github/workflows/gel.yml")?.match(/flisk-sh\/gel\/\.github\/workflows\/gel\.yml@([0-9a-f]{40})/)?.[1];
      const known = pin && Buffer.from(api(`repos/flisk-sh/gel/contents/lib/config.mjs?ref=${pin}`).content, "base64").toString("utf8").includes("cfg.enforce");
      if (!known) { log("  waiting for the GEL pin to reach a version with enforce (the batch job moves it)"); return; }
    }
    if (dry) { log(`  would promote (${week.why})`); return; }
    openPr(repo, base, PROMOTE, "docs/gel.json", JSON.stringify(next, null, 2) + "\n", "chore(gel): mcp-server now blocks", `\`mcp-server\` has been clean here: ${week.why}, it passes on today's tree, and GEL neither reverted nor got stuck on an MCP fix. From now on a change that breaks how directories see the MCP server fails CI. Only this guard changes level.\n\nTo keep it advisory, close this PR or remove the entry later: GEL does not propose it again.\n\nOpened by [scripts/mcp-promote.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/mcp-promote.mjs).`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

log(`## GEL MCP promote${dry ? " (dry run)" : ""}`);
if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }
const repos = opt("repo") ? [opt("repo")] : [...new Set(JSON.parse(gh("search", "code", "mcp_server", "--owner", "flisk-sh", "--filename", "gel.json", "--json", "repository", "--limit", "100")).map((r) => r.repository.nameWithOwner))];
let failed = 0;
for (const repo of repos) {
  try {
    await one(repo);
    if (!dry) resolve(issuesGh, HOME, stuckTitle("mcp-promote", repo), "Cleared: the daily promote run went through.");
  } catch (e) {
    failed++;
    log(`- ${repo}: failed: ${firstLine(e)}`);
    if (!dry) try { raise(issuesGh, HOME, stuckTitle("mcp-promote", repo), `The daily mcp-server promotion failed for ${repo}:\n\n- ${firstLine(e)}\n\nIt tries again tomorrow and closes this issue when it goes through.`); } catch (e2) { log(`  could not write the alarm: ${firstLine(e2)}`); }
  }
}
if (failed) process.exitCode = 1;

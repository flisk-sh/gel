#!/usr/bin/env node
// Keeps docs/bench/mcp-probe.json and docs/bench/worker-usage.json fresh in every repo of --org (default flisk-sh) whose docs/gel.json
// names "mcp_server": {"url"}. The mcp-server and worker-request-budget guards call those files stale after 7 days, and
// nobody should have to re-run `gel mcp-probe` and `gel worker-usage` by hand: this script measures each server the way
// those commands do and puts both files in one commit on the branch gel/bench-refresh, one PR per repo, with squash
// GEL's merge job landing it once every check passed. A later run moves the same branch and PR forward.
// Dry run unless --apply. --only a,b limits the repos.
// Env: GH_TOKEN (contents and pull requests write), GEL_MCP_KEYS (probe keys, from flisk-sh/secrets), CLOUDFLARE_ANALYTICS_TOKEN
// (Account Analytics Read, from flisk-sh/secrets) and CLOUDFLARE_ACCOUNT_ID. Without the Cloudflare token only the probe file
// is refreshed. GEL_PAUSE=1 stops everything.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { probe } from "../lib/mcp-probe.mjs";
import { heldByHand, disarm, batchCarrying, yieldToBatch } from "../lib/org-pr.mjs";
import { measure } from "../lib/worker-usage.mjs";
import { benchTargets, usageFor, asFile } from "../lib/bench-refresh.mjs";
import { signoffFor } from "../lib/credit.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const apply = argv.includes("--apply");
const org = opt("org") ?? "flisk-sh";
const only = opt("only")?.split(",").map((s) => s.trim()).filter(Boolean);
const BRANCH = "gel/bench-refresh";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const GH = process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));
if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
const gh = (...a) => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const api = (...a) => JSON.parse(gh("api", ...a) || "null");
const send = (path, body, method = "POST") => JSON.parse(execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26 }) || "null");
const firstLine = (e) => String(e?.stderr || e?.message || e).split("\n").find(Boolean) ?? "";
const textAt = (repo, path, ref) => {
  try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); }
  catch (e) { if (/404|Not Found/.test(firstLine(e))) return null; throw e; }
};

// --- which repos ---
const repos = JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--json", "nameWithOwner,name,defaultBranchRef"))
  .filter((r) => r.defaultBranchRef?.name && (!only || only.includes(r.name) || only.includes(r.nameWithOwner)));
const entries = [];
for (const r of repos) {
  const base = r.defaultBranchRef.name;
  const gelJson = textAt(r.nameWithOwner, "docs/gel.json", base);
  if (!gelJson || !/mcp_server/.test(gelJson)) continue;
  let wrangler = null;
  for (const w of ["wrangler.toml", "wrangler.jsonc", "wrangler.json"]) { wrangler = textAt(r.nameWithOwner, w, base); if (wrangler) break; }
  entries.push({ repo: r.nameWithOwner, base, gelJson, wrangler });
}
const targets = benchTargets(entries).map((t) => ({ ...t, base: entries.find((e) => e.repo === t.repo).base }));
console.log(`found ${targets.length} MCP server(s): ${targets.map((t) => t.repo).join(", ") || "none"}`);

// --- one account-wide Worker measurement for all of them ---
let usage = null;
const cfToken = process.env.CLOUDFLARE_ANALYTICS_TOKEN;
if (cfToken && targets.some((t) => t.script)) {
  try { usage = await measure({ account: process.env.CLOUDFLARE_ACCOUNT_ID, token: cfToken }); console.log(`usage measured for ${usage.day}: ${usage.scripts.length} Worker(s)`); }
  catch (e) { console.log(`warn  worker usage not measured: ${e.message}`); }
} else if (!cfToken) console.log("warn  CLOUDFLARE_ANALYTICS_TOKEN is not set: only docs/bench/mcp-probe.json is refreshed");

// --- one PR per repo ---
const tally = { pr: 0, moved: 0, fail: 0, dry: 0 };
const me = process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : (apply ? api("user") : null);
const signoff = me ? `\n\n${signoffFor(me)}` : "";
for (const t of targets) {
  try {
    const files = [{ path: t.probeFile, content: asFile(await probe({ url: t.url })) }];
    if (usage && t.script) files.push({ path: t.usageFile, content: asFile(usageFor(usage, t.script)) });
    const failed = JSON.parse(files[0].content).steps.filter((s) => !s.ok && s.required !== false).map((s) => s.step);
    console.log(`probe ${t.repo} ${t.url}: ${failed.length ? `failed ${failed.join(", ")}` : "ok"}${files[1] ? `; ${t.script} ${JSON.parse(files[1].content).scripts[0].requests} requests` : ""}`);
    if (!apply) { tally.dry++; continue; }
    const title = "chore(gel): refresh MCP probe and Worker usage";
    // the batch job (scripts/batch.mjs) carries this change on gel/batch: this job leaves the repo to it
    const batchUrl = batchCarrying(gh, api, t.repo, title);
    if (batchUrl) { yieldToBatch({ gh, api, repo: t.repo, branch: BRANCH, batchUrl, login: me.login, title, apply }); continue; }
    const [open] = JSON.parse(gh("pr", "list", "-R", t.repo, "--head", BRANCH, "--state", "open", "--json", "url"));
    if (open && heldByHand(api, t.repo, open.url, me.login, title)) { console.log(`left  ${open.url} has commits this job did not make, not overwritten`); continue; }
    const head = api(`repos/${t.repo}/git/ref/heads/${t.base}`).object.sha;
    const baseTree = api(`repos/${t.repo}/git/commits/${head}`).tree.sha;
    const tree = send(`repos/${t.repo}/git/trees`, { base_tree: baseTree, tree: files.map((f) => ({ path: f.path, mode: "100644", type: "blob", content: f.content })) });
    const commit = send(`repos/${t.repo}/git/commits`, { message: `${title}\n\nMeasured by flisk-sh/gel scripts/bench-refresh.mjs, so the mcp-server and worker-request-budget guards judge this week's numbers.${signoff}`, tree: tree.sha, parents: [head] });
    // the branch is always one commit on top of the default branch: force-move it, or make it
    try { send(`repos/${t.repo}/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: true }, "PATCH"); }
    catch { send(`repos/${t.repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit.sha }); }
    const url = open?.url ?? gh("pr", "create", "-R", t.repo, "--base", t.base, "--head", BRANCH, "--title", title, "--body",
      `Fresh \`${files.map((f) => f.path).join("` and `")}\`, measured against ${t.url}${files[1] ? ` and Cloudflare's request count for \`${t.script}\` on ${usage.day}` : ""}. The mcp-server and worker-request-budget guards call these files stale after 7 days; [flisk-sh/gel bench-refresh](https://github.com/flisk-sh/gel/blob/main/.github/workflows/bench-refresh.yml) refreshes them twice a week and GEL's merge job merges this PR once every check passed.`).trim();
    if (open) tally.moved++; else tally.pr++;
    disarm(gh, url);
    console.log(`${open ? "moved" : "pr   "} ${url}`);
  } catch (e) { tally.fail++; console.log(`fail  ${t.repo}: ${firstLine(e)}`); }
}
console.log(`done  ${JSON.stringify(tally)}`);
if (tally.fail) process.exit(1);

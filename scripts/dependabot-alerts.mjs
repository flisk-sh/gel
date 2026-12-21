#!/usr/bin/env node
// Fixes open Dependabot alerts that a lockfile update can fix, in every public, non-archived repo of --org (default flisk-sh).
// One PR per repo on the branch gel/dependabot-alert, which the merge-green job merges once every check passed. Dry run unless --apply.
// --only a,b limits the repos. --max N (default 25, "all" for no cap) limits the PRs one run opens or moves.
// npm package-lock.json files are rewritten by `npm update <pkg> --package-lock-only --ignore-scripts`. A package.json with no lockfile
// next to it gets the range of a direct dependency raised to the patched version, when that is the same major. A package that update
// cannot move (bundled inside another package, held by a range, no patch yet) is listed with the reason, never silently left.
// Reads alerts with the token's "Dependabot alerts: read" permission; without it the run stops and says so.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseMax } from "../lib/bump-pin.mjs";
import { fleetGh, makeSettle, heldByHand } from "../lib/fleet-pr.mjs";
import { plan, prText, stillVulnerable, rewriteManifest } from "../lib/dependabot-alerts.mjs";

const { gh, api, post, firstLine, apply, me, signoff, org, only, max } = fleetGh(process.argv.slice(2), parseMax);
const tally = { pr: 0, moved: 0, waiting: 0, left: 0, capped: 0, fail: 0, blocked: 0, nothing: 0 };
const settle = makeSettle({ gh, tally });
// an absolute path, so a planted npm earlier on PATH never runs (SonarCloud S4036)
const NPM = process.env.NPM_BIN || ["/usr/local/bin/npm", "/usr/bin/npm", "/opt/homebrew/bin/npm"].find((p) => existsSync(p));
if (!NPM) { console.log("stop  npm not found in /usr/local/bin, /usr/bin or /opt/homebrew/bin (set NPM_BIN)"); process.exit(1); }
const BRANCH = "gel/dependabot-alert";
const COMMIT = /^fix\(deps\): update .* for Dependabot alerts \(GEL\)$/;

let alerts;
try { alerts = api("--paginate", "--slurp", `orgs/${org}/dependabot/alerts?state=open&per_page=100`).flat(); }
catch (e) { console.log(`stop  cannot read ${org} Dependabot alerts (${firstLine(e)}). The GEL App needs "Dependabot alerts: read"`); process.exit(1); }
const public_ = new Set(JSON.parse(gh("repo", "list", org, "--limit", "400", "--no-archived", "--visibility", "public", "--json", "name")).map((r) => r.name));
alerts = alerts.filter((a) => public_.has(a.repository?.name) && (!only || only.includes(a.repository.name)));
console.log(`${alerts.length} open alerts in ${new Set(alerts.map((a) => a.repository.name)).size} repos`);

const locks = new Map(), raw = new Map(), dirs = new Map();
const LOCKS = /^(bun\.lockb?|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;
// a lockfile of any tool next to a package.json: then the range alone must not change
const lockNextTo = (repo, dir) => {
  const key = `${repo}\n${dir}`;
  if (!dirs.has(key)) {
    try { dirs.set(key, api(`repos/${repo}/contents/${dir}?ref=${base.get(repo)}`).map((f) => f.name).find((n) => LOCKS.test(n)) ?? null); }
    catch { dirs.set(key, "an unreadable directory listing"); }
  }
  return dirs.get(key);
};
const base = new Map();
const getLock = (repo, path) => {
  const key = `${repo}\n${path}`;
  if (!locks.has(key)) {
    try {
      if (!base.has(repo)) base.set(repo, api(`repos/${repo}`).default_branch);
      const text = Buffer.from(api(`repos/${repo}/contents/${path}?ref=${base.get(repo)}`).content, "base64").toString("utf8");
      raw.set(key, text);
      locks.set(key, JSON.parse(text));
    } catch { locks.set(key, null); }
  }
  return locks.get(key);
};

const { fixable, blocked } = plan(alerts, getLock, lockNextTo);
for (const { alert, why } of blocked) { tally.blocked++; console.log(`block ${alert.repository.full_name} #${alert.number} ${alert.security_vulnerability?.package?.name} ${alert.dependency?.manifest_path}: ${why}`); }

const byRepo = Map.groupBy(fixable, (g) => g.repo);
let touched = 0;
for (const [repo, groups] of byRepo) {
  if (touched >= max) { tally.capped++; continue; }
  const dir = mkdtempSync(join(tmpdir(), "gel-alerts-"));
  try {
    const def = base.get(repo);
    const changed = [], fixed = [];
    // a package.json with no lockfile: raise the range in the text itself, no clone and no npm
    for (const g of groups.filter((x) => x.kind === "manifest")) {
      const before = raw.get(`${repo}\n${g.lockPath}`);
      const after = rewriteManifest(before, g.packages);
      if (after !== before) { changed.push({ path: g.lockPath, content: after }); fixed.push(g); }
      else { tally.nothing++; console.log(`none  ${repo} ${g.lockPath} already starts at the patched versions`); }
    }
    if (groups.some((x) => x.kind !== "manifest")) gh("repo", "clone", repo, dir, "--", "--depth", "1", "--branch", def);
    for (const g of groups.filter((x) => x.kind !== "manifest")) {
      const cwd = join(dir, g.dir);
      const before = readFileSync(join(cwd, "package-lock.json"), "utf8");
      execFileSync(NPM, ["update", ...g.packages.keys(), "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd, stdio: ["ignore", "pipe", "pipe"] });
      const after = readFileSync(join(cwd, "package-lock.json"), "utf8");
      const left = stillVulnerable(JSON.parse(after), g.packages);
      for (const n of left) { tally.blocked++; console.log(`block ${repo} ${n} ${g.lockPath}: npm update could not reach the patched version (a range in its parent holds it)`); }
      const kept = new Map([...g.packages].filter(([n]) => !left.includes(n)));
      if (after !== before && kept.size) { changed.push({ path: g.lockPath, content: after }); fixed.push({ ...g, packages: kept }); }
    }
    if (!changed.length) { tally.nothing++; console.log(`none  ${repo} no lockfile changed`); continue; }
    const { title, body } = prText(fixed);
    const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BRANCH, "--state", "open", "--json", "url"));
    if (pr && heldByHand(api, repo, pr.url, me?.login, COMMIT)) { tally.left++; console.log(`left  ${repo} ${pr.url} has commits this job did not make, not overwritten`); continue; }
    if (!apply) { touched++; console.log(`would ${repo} ${changed.map((c) => c.path).join(", ")}: ${fixed.flatMap((g) => [...g.packages.keys()]).join(", ")}`); continue; }
    touched++;
    const head = api(`repos/${repo}/git/ref/heads/${def}`).object.sha;
    const tree = post(`repos/${repo}/git/trees`, { base_tree: api(`repos/${repo}/git/commits/${head}`).tree.sha, tree: changed.map((c) => ({ path: c.path, mode: "100644", type: "blob", content: c.content })) }).sha;
    const commit = post(`repos/${repo}/git/commits`, { message: `${title}\n\n${signoff}`, tree, parents: [head] }).sha;
    try { post(`repos/${repo}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit }); }
    catch { post(`repos/${repo}/git/refs/heads/${BRANCH}`, { sha: commit, force: true }, "PATCH"); }
    let url;
    if (pr) { gh("pr", "edit", pr.url, "--title", title, "--body", body); url = pr.url; tally.moved++; console.log(`moved ${repo} ${url}`); }
    else { url = gh("pr", "create", "-R", repo, "--base", def, "--head", BRANCH, "--title", title, "--body", body).trim(); tally.pr++; console.log(`pr    ${repo} ${url}`); }
    settle(repo, def, url);
  } catch (e) { tally.fail++; console.log(`FAIL  ${repo} ${firstLine(e)}`); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

if (tally.capped) console.log(`\n--max ${max} reached: ${tally.capped} repos left for the next run`);
console.log(`\nAlerts: ${tally.pr} PRs opened, ${tally.moved} moved, ${tally.waiting} left to the merge job, ${tally.left} left to a person, ${tally.blocked} alerts a lockfile update cannot fix, ${tally.nothing} repos with no change, ${tally.capped} capped, ${tally.fail} failed${apply ? "" : " (dry run, pass --apply)"}`);
if (tally.fail) process.exit(1);

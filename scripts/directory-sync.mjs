#!/usr/bin/env node
// Directory sync (workflow .github/workflows/directory-sync.yml). Input: the listings JSON the watcher read from
// claude.ai/directory/manage (env LISTINGS, see lib/directory-sync.mjs for the shape). Per listing it keeps one issue
// in flisk-sh/gel (label directory-finding), starts Autofix for the repo, works out whether everything GEL can fix
// is fixed, and posts that verdict as a comment the watcher reads back. Kill switch: GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LABEL, issueTitle, issueBody, verdict, verdictComment, fixerFor, informational } from "../lib/directory-sync.mjs";

if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
const HOME = process.env.GEL_REPO || "flisk-sh/gel";
const dry = process.argv.includes("--dry-run");
const run = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26, ...o });
const gh = (a, token, input) => run("gh", a, { env: { ...process.env, GH_TOKEN: token || process.env.GH_TOKEN }, input });
const ISSUES = process.env.ISSUES_TOKEN; // this repo's own token: issues and workflow dispatch here
const api = (path) => { try { return JSON.parse(gh(["api", path]) || "null"); } catch { return null; } };

let listings;
try { listings = JSON.parse(process.env.LISTINGS || "[]"); } catch (e) { console.log(`stop  LISTINGS is not JSON: ${e.message}`); process.exit(1); }
if (!Array.isArray(listings)) listings = listings.listings || [];
const date = new Date().toISOString().slice(0, 10);

const treeOf = (repo, sha, dir) => { const t = api(`repos/${repo}/contents/${dir}?ref=${sha}`); return Array.isArray(t) ? t.map((x) => `${x.path}:${x.sha}`).sort((a, b) => a.localeCompare(b)).join(",") : null; };
const out = [];
if (!dry) try { gh(["label", "create", LABEL, "-R", HOME, "--color", "d93f0b", "--description", "A Claude directory finding the GEL bot works on"], ISSUES); } catch { /* exists */ }

for (const l of listings) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(l.repo || "")) { console.log(`skip  ${l.name}: no repo`); continue; }
  const repo = l.repo;
  const meta = api(`repos/${repo}`);
  const branch = meta?.default_branch || "main";
  const head = api(`repos/${repo}/commits/${branch}`)?.sha;
  // 1. one issue per listing
  const found = JSON.parse(gh(["issue", "list", "-R", HOME, "--label", LABEL, "--state", "open", "--search", `in:title "${issueTitle(l)}"`, "--json", "number,title"], ISSUES) || "[]").find((i) => i.title === issueTitle(l));
  const body = issueBody(l, date);
  let num = found?.number;
  if (!dry) {
    if (num) gh(["issue", "edit", String(num), "-R", HOME, "--body-file", "-"], ISSUES, body);
    else num = Number(gh(["issue", "create", "-R", HOME, "--title", issueTitle(l), "--label", LABEL, "--body-file", "-"], ISSUES, body).trim().split("/").pop());
  }
  // 2. ask the bot for a fix
  // Only the fixers this listing's findings need: a dispatch with no fixer queues every job and fills the org's runners.
  const fixers = [...new Set((l.findings || []).filter((f) => !informational(f)).map(fixerFor).filter(Boolean))];
  if (!dry) for (const fixer of fixers) try { gh(["workflow", "run", "Autofix", "-R", HOME, "-f", `repo=${repo}`, "-f", `fixer=${fixer}`], ISSUES); } catch (e) { console.log(`warn  Autofix dispatch for ${repo}: ${e.stderr || e.message}`); }
  // 3. facts
  const prs = JSON.parse(gh(["pr", "list", "-R", repo, "--state", "open", "--json", "headRefName,title"]) || "[]");
  const openBotPrs = prs.filter((p) => /^gel\/fix-(directory-policy|privacy-page)$/.test(p.headRefName)).length; // only the fixes this verdict waits for, not pin bumps
  // "Fixed" means the bot has nothing left it can fix: lines fixText would still rewrite. What it can never rewrite (the
  // product's own commands, packages, real addresses) is for the appeal, not a reason to wait forever.
  let guardFindings = null;
  const fixerFile = join(process.cwd(), "lib", "fix-directory-policy.mjs");
  if (existsSync(fixerFile) && l.kind === "plugin") {
    const dir = mkdtempSync(join(tmpdir(), "dirsync-"));
    try {
      run("git", ["clone", "--depth", "1", "-q", `https://github.com/${repo}.git`, dir]);
      const { fixText } = await import("../lib/fix-directory-policy.mjs");
      const files = run("git", ["-C", dir, "ls-files"]).split("\n").filter((f) => f && f.endsWith(".md") && (!l.pluginDir || f.startsWith(l.pluginDir + "/")));
      guardFindings = files.reduce((n, f) => n + fixText(readFileSync(join(dir, f), "utf8")).fixed, 0);
    } catch (e) { console.log(`warn  fixer on ${repo}: ${e.message}`); }
    finally { rmSync(dir, { recursive: true, force: true }); }
  } else if (l.kind === "connector") guardFindings = 0;
  const hasPrivacyPage = !!api(`repos/${repo}/contents/PRIVACY.md?ref=${branch}`)?.sha;
  const privacyUrlIsHome = !!l.privacyUrl && /^https?:\/\/[^/]+\/?$/.test(l.privacyUrl);
  const facts = {
    openBotPrs, guardFindings, hasPrivacyPage, privacyUrlIsHome,
    pluginTreeAtChecked: l.pluginDir && l.checkedSha ? treeOf(repo, l.checkedSha, l.pluginDir) : null,
    pluginTreeAtHead: l.pluginDir && head ? treeOf(repo, head, l.pluginDir) : null,
  };
  const v = verdict(l, facts);
  out.push({ ...v, issue: num ? `https://github.com/${HOME}/issues/${num}` : null });
  if (!dry && num) gh(["issue", "comment", String(num), "-R", HOME, "--body-file", "-"], ISSUES, verdictComment(v, date));
  console.log(`${v.allFixed ? "fixed" : "open "}  ${l.name}: ${v.action}${v.open.length ? ` (${v.open.join("; ")})` : ""}`);
}
console.log(`VERDICTS ${JSON.stringify(out)}`);

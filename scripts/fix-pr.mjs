// Fix a failing pull request in place: run the offline fixers GEL has (pinned-actions, sonar-patterns, crawl-trap, directory-policy, workflow-checkout-safety, workflow-job-permissions) on the checkout
// of the PR branch, keep only edits to files the PR already changes, and push one commit to the PR branch.
//
//   node scripts/fix-pr.mjs --base <base sha> --repo owner/name [--branch name] [--remote origin] [--dry-run]
//     [--no-push]       commit and stop: the caller pushes (scripts/pr-findings.mjs, so no fixer ever sees its token)
//     [--self-merging]  only the fixers whose change may merge unread (autoMerge in lib/fixers.mjs)
//
// Run from the root of the PR checkout (full history, so `base...HEAD` works), by .github/workflows/gel-fix.yml with a token
// that may push (a commit pushed with the job's own GITHUB_TOKEN starts no workflow, so CI would never re-run on the fix).
// Safe to repeat: when the fixers find nothing better there is nothing to commit and nothing is pushed.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isPaused } from "../lib/brakes.mjs";
import { FIXERS as ALL, PR_FIXERS } from "../lib/fixers.mjs";
import { CO_AUTHOR } from "../lib/credit.mjs";

// The fixers that run offline (lib/fixers.mjs): mcp-server needs the network and a model, so only the nightly loop runs it.
export const FIXERS = PR_FIXERS;
// A commit this script made says so, so a later run (or a person) can tell it apart.
export const MARK = "[gel-fix]";

// Of the files the fixers edited, the ones to keep: only files the pull request itself changes. The rest go back, so a PR
// never grows by edits to code it did not touch (the sonar fixer scans the whole tree).
export function plan(edited, changedInPr) {
  const pr = new Set(changedInPr);
  return { keep: edited.filter((f) => pr.has(f)), revert: edited.filter((f) => !pr.has(f)) };
}

export function message(fixed) {
  return `fix(gel): ${fixed.join(", ")} ${MARK}\n\nPushed by the GEL fix workflow (flisk-sh/gel scripts/fix-pr.mjs): ${fixed.join(", ")} failed on this pull request, and the\nfixers changed only files this pull request already touches. Revert the commit to undo it.`;
}

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

export function run(argv, env = process.env) {
  const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
  const out = [];
  const log = (s) => { out.push(s); console.log(s); if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, s + "\n"); };
  if (isPaused(env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); return { pushed: false, fixed: [], log: out }; }
  const base = opt("base"), repo = opt("repo"), remote = opt("remote", "origin");
  const dry = argv.includes("--dry-run");
  if (!base || !repo) throw new Error("usage: fix-pr.mjs --base <sha> --repo owner/name [--branch name] [--remote origin] [--dry-run]");
  const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); // NOSONAR S4036: runs the git or gh the user has on PATH, like any CLI
  const lines = (s) => s.split("\n").filter(Boolean);

  const branch = opt("branch") ?? git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch === "HEAD") throw new Error("detached HEAD: pass --branch");
  if (git("status", "--porcelain")) throw new Error("the checkout has uncommitted changes; run on a clean checkout");
  const changedInPr = lines(git("diff", "--name-only", `${base}...HEAD`));
  if (!changedInPr.length) { log("The pull request changes no files."); return { pushed: false, fixed: [], log: out }; }

  // a file a fixer created has no version in HEAD to go back to: it is removed instead
  const inHead = (f) => { try { git("cat-file", "-e", `HEAD:${f}`); return true; } catch { return false; } };
  const fixed = [];
  for (const fixer of argv.includes("--self-merging") ? FIXERS.filter((n) => ALL[n].autoMerge) : FIXERS) {
    let better = false, report = {};
    try {
      const o = execFileSync(process.execPath, [join(here, "bin", "gel.mjs"), "fix", fixer, "--root", ".", "--repo", repo, "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...env, GITHUB_REPOSITORY: "" } });
      report = JSON.parse(o); better = true;
    } catch (e) { try { report = JSON.parse(e.stdout || "{}"); } catch { report = {}; } }
    if (!better) {
      for (const f of report.files ?? []) if (!inHead(f)) git("rm", "-qf", "--ignore-unmatch", "--", f);
      git("checkout", "--", "."); // a fixer writes before the guards judge it: drop its edits (earlier fixers' are staged, so they stay)
      log(`- ${fixer}: nothing to fix${report.worse?.length ? ` (would make ${report.worse.join(", ")} worse)` : ""}`);
      continue;
    }
    git("add", "-A"); // stage a fixer that was better, so a later one that is not cannot undo it
    fixed.push(fixer);
    log(`- ${fixer}: ${report.before?.[fixer]} -> ${report.after?.[fixer]} findings in ${(report.files ?? []).join(", ")}`);
  }
  const edited = lines(git("diff", "--name-only", "HEAD"));
  const { keep, revert } = plan(edited, changedInPr);
  for (const f of revert) { if (inHead(f)) { git("reset", "-q", "HEAD", "--", f); git("checkout", "HEAD", "--", f); } else git("rm", "-qf", "--", f); log(`- left alone ${f}: this pull request does not change it`); }
  if (!keep.length) { log("Nothing to push: no fix lands in a file this pull request changes."); return { pushed: false, fixed: [], log: out }; }
  if (dry) { log(`Dry run: would commit ${keep.join(", ")} to ${branch}.`); return { pushed: false, fixed, keep, log: out }; }
  git("add", "--", ...keep);
  git("-c", "user.name=GEL fix", "-c", "user.email=noreply@flisk.sh", "commit", "-q", "-s", "--trailer", CO_AUTHOR, "-m", message(fixed));
  if (argv.includes("--no-push")) return { pushed: false, fixed, keep, log: out };
  git("push", "-q", remote, `HEAD:refs/heads/${branch}`);
  log(`Pushed ${keep.join(", ")} to ${branch}.`);
  return { pushed: true, fixed, keep, log: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { run(process.argv.slice(2)); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}

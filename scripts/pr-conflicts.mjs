#!/usr/bin/env node
// Every open pull request in the org that conflicts with its base: merge the base in, resolve, push (lib/pr-conflicts.mjs).
// Only branches of the same repository (never a fork), never a draft. What it cannot resolve is left as it was and
// gets one comment per head commit. Kill switch: GEL_PAUSE=1.   node scripts/pr-conflicts.mjs [--max 10] [--dry-run]
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isPaused } from "../lib/brakes.mjs";
import { isTemporary, mergeBase } from "../lib/pr-conflicts.mjs";
import { withRetry } from "../lib/fix-mcp.mjs";
import { ask as askInference } from "../board/inference-agent.mjs";

const args = process.argv.slice(2);
const max = Number(args.includes("--max") ? args[args.indexOf("--max") + 1] : 10);
const dry = args.includes("--dry-run") || !process.env.GH_TOKEN;
const sh = (cmd, a) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
const ask = (prompt) => withRetry(() => askInference(prompt, { url: process.env.FLISK_INFERENCE_URL ?? "https://inference.flisk.si/v1", key: process.env.FLISK_INFERENCE_KEY, model: process.env.FLISK_INFERENCE_MODEL ?? "flisk-wolf" }));
const first = (e) => String(e?.stderr || e?.message || e).split("\n")[0];

if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }
if (!dry) sh("gh", ["auth", "setup-git"]);
const prs = JSON.parse(sh("gh", ["search", "prs", "--owner", "flisk-sh", "--state", "open", "--limit", "1000", "--json", "number,repository,isDraft"]));
let done = 0;
log(`## GEL conflicts: ${prs.length} open pull requests${dry ? " (dry run)" : ""}`);
for (const p of prs) {
  if (done >= max) break;
  if (p.isDraft) continue;
  const repo = p.repository.nameWithOwner, n = String(p.number), name = `${repo}#${n}`;
  let pr, dir;
  try {
    pr = JSON.parse(sh("gh", ["pr", "view", n, "-R", repo, "--json", "mergeable,isCrossRepository,headRefName,headRefOid,baseRefName,autoMergeRequest,comments"]));
    if (pr.mergeable !== "CONFLICTING" || pr.isCrossRepository) continue;
    const mark = `<!-- gel:conflicts v4 ${pr.headRefOid} -->`;
    if (pr.comments.some((c) => c.body.includes(mark))) continue;
    dir = mkdtempSync(join(tmpdir(), "gel-conflict-"));
    sh("gh", ["repo", "clone", repo, dir, "--", "-q", "--filter=blob:none", "--branch", pr.headRefName]);
    done++;
    let files;
    try { files = await mergeBase(dir, pr.baseRefName, ask); }
    catch (e) {
      const trace = e?.detail ? JSON.stringify(e.detail, null, 2) : "";
      log(`- ${name}: left as it is, ${first(e)}${trace ? `\n\n<details><summary>trace</summary>\n\n\`\`\`json\n${trace}\n\`\`\`\n</details>` : ""}`);
      // a rate limit or an outage says nothing about the conflict: no mark, the next run tries again
      if (!dry && !isTemporary(e)) sh("gh", ["pr", "comment", n, "-R", repo, "--body", `${mark}\nGEL could not resolve the conflict with \`${pr.baseRefName}\`: ${first(e)}. It tries again after the next commit.${trace ? `\n\n<details><summary>trace</summary>\n\n\`\`\`json\n${trace}\n\`\`\`\n</details>` : ""}`]);
      continue;
    }
    if (dry) { log(`- ${name}: would push, resolved ${files.join(", ") || "without conflicts"}`); continue; }
    // resolved text merges by itself only where a required check stands between it and the base branch
    if (files.length && pr.autoMergeRequest) {
      const rules = JSON.parse(sh("gh", ["api", `repos/${repo}/rules/branches/${pr.baseRefName}`]));
      if (!rules.some((r) => r.type === "required_status_checks")) sh("gh", ["pr", "merge", n, "-R", repo, "--disable-auto"]);
    }
    sh("git", ["-C", dir, "push", "-q", "origin", `HEAD:${pr.headRefName}`]); // never forced: a newer push wins
    log(`- ${name}: merged ${pr.baseRefName}${files.length ? `, resolved ${files.join(", ")}` : ""}`);
  } catch (e) { log(`- ${name}: failed, ${first(e)}`); }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
}
log(`${done} conflicting pull requests handled (max ${max})`);

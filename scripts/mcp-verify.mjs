// Proof after merge for MCP fixes: for every gel/fix-mcp-server PR merged in the last few days that has no verdict yet, wait for
// the repo's deploy of the merge commit, probe the live server again, and compare with the probe the PR committed (the server as
// it was before the fix went live). A required step that passed and now fails, or tools that disappeared, is a regression: open a
// revert PR (GitHub's own revert), turn on auto-merge for it, and file one issue with both probes. Either way it comments on the
// PR once, with a marker, so a later run skips it.
//
//   node scripts/mcp-verify.mjs [--days 3] [--repo owner/name] [--dry-run]
//
// GH_TOKEN must be able to comment and open PRs in the target repos; ISSUES_TOKEN files the issue in the repo that runs this. Kill switch: GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { autoMergeWithFallback } from "../lib/bump-pin.mjs";
import { isPaused } from "../lib/brakes.mjs";
import { probe } from "../lib/mcp-probe.mjs";
import { revertTitle } from "../lib/stuck.mjs";

export const MARK = "<!-- gel-mcp-verify -->";
export const BRANCH = "gel/fix-mcp-server";

/** Pure: the regressions between the probe before a fix and the live probe after it. */
export function regressions(before, after) {
  const out = [];
  const was = new Map((before?.steps ?? []).map((s) => [s.step, s]));
  for (const s of after?.steps ?? []) {
    const b = was.get(s.step);
    if (s.required !== false && !s.ok && (!b || b.ok)) out.push(`${s.step}: passed before, now ${s.status ? `HTTP ${s.status}` : "no answer"}${s.error ? ` (${s.error})` : ""}`);
  }
  const nb = (before?.tools ?? []).length, na = (after?.tools ?? []).length;
  if (na < nb) out.push(`tools/list: ${nb} tools before, ${na} now`);
  return out;
}

/** Pure: what to do with one merged PR, given its deploy state. */
export function verdictFor({ deploy, minutesSinceMerge }) {
  if (deploy === "pending") return "wait";
  if (deploy === "failure") return "revert";
  // no deploy workflow: give a manual or external deploy an hour
  if (deploy === "none" && minutesSinceMerge < 60) return "wait";
  return "probe";
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
  const dry = args.includes("--dry-run") || !process.env.GH_TOKEN;
  const sh = (cmd, a, o = {}) => execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...o });
  const gh = (...a) => sh("gh", a);
  // issues go to the repo that runs this, with its workflow token (lib/stuck.mjs)
  const ghIssues = (...a) => sh("gh", a, { env: { ...process.env, GH_TOKEN: process.env.ISSUES_TOKEN || process.env.GH_TOKEN } });
  const api = (path) => JSON.parse(gh("api", path));
  const log = (s) => { console.log(s); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, s + "\n"); };
  const fileAt = (repo, path, ref) => { try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); } catch { return null; } };

  log(`## GEL MCP verify${dry ? " (dry run)" : ""}`);
  if (isPaused(process.env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); process.exit(0); }
  const since = new Date(Date.now() - Number(opt("days", "3")) * 86400000).toISOString().slice(0, 10);
  const query = ["search", "prs", "--owner", "flisk-sh", "--head", BRANCH, "--merged", `--merged-at=>=${since}`, "--json", "url,number,repository", "--limit", "50"];
  let prs = JSON.parse(gh(...query));
  if (opt("repo")) prs = prs.filter((p) => p.repository.nameWithOwner === opt("repo"));
  if (!prs.length) log("No merged MCP fix PRs to check.");
  for (const pr of prs) {
    const repo = pr.repository.nameWithOwner;
    try {
      const v = JSON.parse(gh("pr", "view", pr.url, "--json", "mergeCommit,mergedAt,comments,id"));
      if (v.comments.some((c) => c.body.includes(MARK))) { log(`- ${pr.url}: already checked`); continue; }
      const sha = v.mergeCommit.oid;
      const runs = api(`repos/${repo}/actions/runs?head_sha=${sha}&per_page=50`).workflow_runs.filter((r) => /deploy|release|publish/i.test(r.name));
      const deploy = !runs.length ? "none" : runs.some((r) => r.status !== "completed") ? "pending" : runs.some((r) => r.conclusion === "failure") ? "failure" : "success";
      const minutes = (Date.now() - Date.parse(v.mergedAt)) / 60000;
      let verdict = verdictFor({ deploy, minutesSinceMerge: minutes });
      if (verdict === "wait") { log(`- ${pr.url}: waiting (deploy ${deploy})`); continue; }
      const cfg = JSON.parse(fileAt(repo, "docs/gel.json", sha) ?? "{}");
      const url = cfg.mcp_server?.url;
      const resultFile = cfg.mcp_server?.result ?? "bench/mcp-probe.json";
      const before = JSON.parse(fileAt(repo, resultFile, sha) ?? "{}");
      let found = [];
      let live = null;
      if (verdict === "probe") {
        if (!url) { log(`- ${pr.url}: no mcp_server.url in docs/gel.json, nothing to probe`); continue; }
        live = await probe({ url });
        found = regressions(before, live);
        verdict = found.length ? "revert" : "ok";
      } else found = [`the deploy of ${sha.slice(0, 7)} failed`];
      const table = live ? `\n\n| step | before | live |\n|---|---|---|\n${live.steps.map((s) => `| ${s.step} | ${before.steps?.find((b) => b.step === s.step)?.ok ? "ok" : "-"} | ${s.ok ? "ok" : `FAIL ${s.status || ""}`} |`).join("\n")}` : "";
      if (verdict === "ok") {
        log(`- ${pr.url}: live and no worse`);
        if (!dry) gh("pr", "comment", pr.url, "--body", `${MARK}\nGEL checked the live server after this merged (deploy: ${deploy}): no step that passed before fails now.${table}`);
        continue;
      }
      log(`- ${pr.url}: regression, reverting: ${found.join("; ")}`);
      if (dry) continue;
      const rev = JSON.parse(gh("api", "graphql", "-f", "query=mutation($id:ID!){revertPullRequest(input:{pullRequestId:$id}){revertPullRequest{url}}}", "-f", `id=${v.id}`));
      const revUrl = rev.data.revertPullRequest.revertPullRequest.url;
      const m = autoMergeWithFallback({
        attempt: () => { try { gh("pr", "merge", revUrl, "--auto", "--squash"); return ""; } catch (e) { return String(e.stderr ?? e.message).split("\n")[0]; } },
        enableSetting: () => {},
        mergeGreen: () => {
          const s = JSON.parse(gh("pr", "view", revUrl, "--json", "mergeStateStatus,statusCheckRollup"));
          const ok = (c) => ["SUCCESS", "SKIPPED", "NEUTRAL"].includes(c.conclusion ?? c.state);
          if (s.mergeStateStatus !== "CLEAN" || !(s.statusCheckRollup ?? []).every(ok)) return false;
          gh("pr", "merge", revUrl, "--squash", "--delete-branch");
          return true;
        },
      });
      // in the repo that runs the loop, with its workflow token: the flisk-gel App has no issues permission (lib/stuck.mjs)
      const home = process.env.GITHUB_REPOSITORY || "flisk-sh/gel";
      const issue = ghIssues("issue", "create", "-R", home, "--title", `${revertTitle(repo)}: ${found[0].slice(0, 80)}`, "--body",
        `${pr.url} merged an MCP fix, and the live server got worse:\n\n${found.map((f) => `- ${f}`).join("\n")}${table}\n\nThe revert is ${revUrl} (merge: ${m.outcome}). The GEL loop opens no new MCP fix in that repo while this issue is open; close it once the cause is fixed.\n\nOpened by [scripts/mcp-verify.mjs](https://github.com/flisk-sh/gel/blob/main/scripts/mcp-verify.mjs).`).trim();
      gh("pr", "comment", pr.url, "--body", `${MARK}\nGEL found a regression after this merged and reverted it in ${revUrl}: ${found.join("; ")}. Issue: ${issue}.${table}`);
    } catch (e) {
      log(`- ${pr.url}: failed: ${String(e.stderr || e.message).split("\n")[0]}`);
    }
  }
}

#!/usr/bin/env node
// Trace watch: reads the error groups of Flisk Traces and prints trace-watch.json on stdout:
//   { at, repos: { "<owner/repo>": ["Trace group <id>: ..."] }, groups: { "<id>": { repo, since, last, status, ... } } }
// scripts/red-defaults.mjs adds `repos` to its list (as the site watch's file), and a group that began with a deploy gets a revert pull request.
// Rules in lib/trace-watch.mjs, reasons in docs/adr/0044. Nothing from an error's text is printed or published: only facts() (app, repository,
// route, kind, count, first and last seen, commit, group id). Without a job token (lib/trace-read.mjs) it prints nothing and says so.
//
//   node scripts/trace-watch.mjs [--previous trace-watch.json] [--notes notes.json] [--usage usage.json] [--dry-run]
//
// GH_TOKEN must be able to open and comment on pull requests in the app repositories. Kill switch: GEL_PAUSE=1.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { autoMergeWithFallback } from "../lib/bump-pin.mjs";
import { isPaused } from "../lib/brakes.mjs";
import { NO_ACCESS, readGroups } from "../lib/trace-read.mjs";
import { LOOKS, lookOf, score, scoreLine } from "../lib/trace-proof.mjs";
import { notesOf, plan, previousOf } from "../lib/trace-watch.mjs";

/** The real GitHub calls, as plan() wants them. */
export function githubIo(gh = (...a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 })) { // NOSONAR S4036: runs the gh the user has on PATH, like any CLI
  const api = (path) => JSON.parse(gh("api", path));
  // "There is none" is an answer; any other fault is not, and must not read as one.
  const orNull = (path) => { try { return api(path); } catch (e) { if (/HTTP 404/.test(`${e?.stderr ?? ""}${e?.message ?? ""}`)) return null; throw e; } };
  return {
    commit: async (repo, sha) => { try { const c = api(`repos/${repo}/commits/${sha}`); return { date: c.commit?.committer?.date ?? c.commit?.author?.date }; } catch { return null; } },
    defaultBranch: async (repo) => api(`repos/${repo}`).default_branch,
    pulls: async (repo, sha) => api(`repos/${repo}/commits/${sha}/pulls`).map((p) => ({ number: p.number, url: p.html_url, title: p.title, merged_at: p.merged_at, base: { ref: p.base?.ref }, merge_commit_sha: p.merge_commit_sha, nodeId: p.node_id })),
    mergedSince: async (repo, iso) => api(`repos/${repo}/commits?since=${encodeURIComponent(iso)}&per_page=1`).length > 0,
    prState: async (url) => ({ OPEN: "open", MERGED: "merged", CLOSED: "closed" })[JSON.parse(gh("pr", "view", url, "--json", "state")).state] ?? "open",
    mergedAt: async (url) => { const [, repo, n] = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(url); return orNull(`repos/${repo}/pulls/${n}`)?.merged_at ?? null; },
    // The newest pull request from our own branch claude/<repository>-fix-trace-<group id>, an open one first. A fork cannot make one. Asked for
    // by its branch, and compared with the base, because Traces keeps the old name of a renamed repository: chat opens more than 50 pull requests in a few days, and a fix has to be found for two weeks.
    fixOf: async (repo, id) => {
      const [org, name] = repo.split("/");
      const ours = api(`repos/${repo}/pulls?state=all&sort=created&direction=desc&per_page=50&head=${org}:claude/${name}-fix-trace-${id}`)
        .filter((p) => p.head?.repo && p.head.repo.full_name === (p.base?.repo?.full_name ?? repo) && p.head.ref === `claude/${name}-fix-trace-${id}`);
      const p = ours.find((x) => x.state === "open") ?? ours.find((x) => x.merged_at);
      return p ? { state: p.state, url: p.html_url, merged_at: p.merged_at } : null;
    },
    // What the fixer wrote down when it changed nothing. No file is the normal case.
    look: async (id) => {
      const file = orNull(`repos/flisk-sh/gel/contents/${id}.json?ref=${LOOKS}`);
      return file && lookOf(Buffer.from(file.content, "base64").toString("utf8"), id, Date.now());
    },
    comment: async (prUrl, body) => { gh("pr", "comment", prUrl, "--body", body); },
    // GitHub's own revert, then auto-merge for it, the way scripts/mcp-verify.mjs does.
    revert: async (repo, pr) => {
      const rev = JSON.parse(gh("api", "graphql", "-f", "query=mutation($id:ID!){revertPullRequest(input:{pullRequestId:$id}){revertPullRequest{url}}}", "-f", `id=${pr.nodeId}`));
      const url = rev.data.revertPullRequest.revertPullRequest.url;
      autoMergeWithFallback({
        attempt: () => { try { gh("pr", "merge", url, "--auto", "--squash"); return ""; } catch (e) { return String(e.stderr ?? e.message).split("\n")[0]; } },
        enableSetting: () => {},
        mergeGreen: () => {
          const s = JSON.parse(gh("pr", "view", url, "--json", "mergeStateStatus,statusCheckRollup"));
          const ok = (c) => ["SUCCESS", "SKIPPED", "NEUTRAL"].includes(c.conclusion ?? c.state);
          if (s.mergeStateStatus !== "CLEAN" || !(s.statusCheckRollup ?? []).every(ok)) return false;
          gh("pr", "merge", url, "--squash", "--delete-branch");
          return true;
        },
      });
      return url;
    },
  };
}

/**
 * The whole job with its parts as parameters, so a test can run it. Returns the text for stdout, or "" when there is nothing to publish
 * (paused, or no access to Traces: an empty file is never "all fine").
 */
export async function run({ argv = [], env = {}, read = readGroups, io, log = (s) => console.error(s), now = Date.now(), readFile = (f) => readFileSync(f, "utf8"), writeFile = writeFileSync }) {
  const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  if (isPaused(env.GEL_PAUSE)) { log("Paused: GEL_PAUSE is set, nothing was done."); return ""; }
  const answer = await read({ days: 14 });
  if (!answer) { log(NO_ACCESS); return ""; }
  if (answer.cut > 0) log(`::warning::Traces has ${answer.cut} more groups than it sent, the ones with the fewest events: they are not on the list`);
  let previous = {};
  try { previous = previousOf(readFile(opt("previous") ?? "/dev/null")); } catch { /* the first run */ }
  const github = io ?? githubIo();
  // Revert pull requests this job opened that are still open count against the cap (the brakes of lib/brakes.mjs).
  let openReverts = 0;
  for (const h of Object.values(previous).filter((x) => x?.status === "reverting").slice(0, 20)) if ((await github.prState(h.pr).catch(() => "open")) === "open") openReverts++;
  const { out, log: lines } = await plan({ groups: answer.groups ?? [], previous, now, io: github, dry: argv.includes("--dry-run"), openReverts });
  for (const l of lines) log(l);
  out.score = score(out.groups);
  log(scoreLine(out.score));
  // The text of the listed errors, for the fixer. It goes into a file of its own that the workflow sends to a private repository, never into
  // the log, the summary or trace-watch.json.
  const notes = opt("notes");
  if (notes) writeFile(notes, JSON.stringify({ at: out.at, groups: notesOf(answer.groups, new Set(Object.entries(out.groups).filter(([, h]) => h.status === "open").map(([id]) => id))) }, null, 2));
  // What visitors did on each website, for whoever improves a page. Like the notes, it goes only to the private repository.
  const usage = opt("usage");
  if (usage && answer.usage?.length) writeFile(usage, JSON.stringify({ at: out.at, pages: answer.usage }, null, 2));
  return JSON.stringify(out, null, 2);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = await run({ argv: process.argv.slice(2), env: process.env });
  if (text) console.log(text);
}

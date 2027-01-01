// What GEL's org jobs share: their gh helpers, the hand-commit check, and handing a PR to the merge-green job.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { RESTARTS } from "./merge-green.mjs";
import { AUTHOR as RESOLVER } from "./pr-conflicts.mjs";
import { signoffFor } from "./credit.mjs";
import { BRANCH as BATCH_BRANCH, carries } from "./batch/plan.mjs";

const headline = (c) => c.commit.message.split("\n")[0];
// the conflict job's merge of the base branch (lib/pr-conflicts.mjs): counted as a hand commit, it stopped every later rebuild
const resolved = (c) => c.commit.author?.name === RESOLVER && /^Merge \S+?(, resolving .+)? \(GEL\)$/.test(headline(c));

/**
 * Pure: does the PR branch hold a commit this job did not make? `commits` as the pulls API lists them, `title` the job's
 * commit headline (a RegExp where it changes from run to run). The merge job's "run the checks again" commit is empty and
 * and the conflict job's merge commit do not count. A job that rebuilds its branch with a force push asks this first, so a fix pushed by hand stays.
 */
export const handMade = (commits, login, title) => commits.some((c) => !resolved(c) && (c.author?.login !== login || !(RESTARTS.includes(headline(c)) || (title instanceof RegExp ? title.test(headline(c)) : headline(c) === title))));

/** handMade for an open PR, by its URL. */
export const heldByHand = (api, repo, prUrl, login, title) => handMade(api(`repos/${repo}/pulls/${prUrl.split("/").pop()}/commits?per_page=100`), login, title);

/** Auto-merge an earlier run armed waits for the required checks alone: take it off. */
export const disarm = (gh, prUrl) => { try { gh("pr", "merge", prUrl, "--disable-auto"); } catch { /* not armed */ } };

/** The gh every org script runs, by absolute path (undefined when there is none). */
export const ghBin = () => process.env.GH_BIN || ["/usr/bin/gh", "/usr/local/bin/gh", "/opt/homebrew/bin/gh"].find((p) => existsSync(p));

/** No single call to GitHub takes this long. */
export const GH_TIMEOUT_MS = 3 * 60_000;

/** The pauses before a call that GitHub failed on its side is made again. */
export const SERVER_ERROR_PAUSES_MS = [2_000, 10_000];
const serverError = (e) => /HTTP 5\d\d|your request timed out/i.test(String(e.stderr ?? ""));
const writes = /^(-X|--method|-f|-F|--field|--raw-field|--input)/;
// asking these twice changes nothing: a read, and a git object, which is kept by what it holds and moves no branch
const repeatable = (a) => (a[0] === "api" && !a.some((x) => writes.test(x))) || a[0] === "search" || ((a[0] === "pr" || a[0] === "repo") && (a[1] === "list" || a[1] === "view"));

/**
 * The gh helpers every org script uses, and its common flags (--apply, --org, --only, --max). Exits when gh is missing
 * or GEL_PAUSE is set. `read` returns null only for "not found": a file it could not read is never written over.
 */
export function orgGh(argv, parseMax) {
  const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const GH = ghBin();
  if (!GH) { console.log("stop  gh not found in /usr/bin, /usr/local/bin or /opt/homebrew/bin (set GH_BIN)"); process.exit(1); }
  // a call that hangs must not hold the job, and with it the only slot of the merge job (docs/adr/0052)
  const timeout = Number(process.env.GEL_GH_TIMEOUT_MS) || GH_TIMEOUT_MS;
  const again = (may, call) => {
    for (let n = 0; ; n++) {
      try { return call(); }
      catch (e) {
        if (!may || n === SERVER_ERROR_PAUSES_MS.length || !serverError(e)) throw e;
        const ms = process.env.GEL_RETRY_MS ? Number(process.env.GEL_RETRY_MS) : SERVER_ERROR_PAUSES_MS[n];
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
      }
    }
  };
  const gh = (...a) => again(repeatable(a), () => execFileSync(GH, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26, timeout }));
  const api = (...a) => JSON.parse(gh("api", ...a) || "null");
  const post = (path, body, method = "POST") => JSON.parse(again(method === "POST" && /\/git\/(blobs|trees|commits)$/.test(path), () => execFileSync(GH, ["api", "-X", method, path, "--input", "-"], { input: JSON.stringify(body), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 26, timeout })));
  const firstLine = (e) => String(e.stderr || e.message).split("\n")[0];
  const notFound = (e) => /404|Not Found/.test(String(e.stderr ?? e.message));
  const read = (repo, path, ref) => {
    try { return Buffer.from(api(`repos/${repo}/contents/${path}?ref=${ref}`).content, "base64").toString("utf8"); }
    catch (e) { if (notFound(e)) return null; throw e; }
  };
  if (["1", "true", "on", "yes"].includes(String(process.env.GEL_PAUSE ?? "").toLowerCase())) { console.log("GEL_PAUSE is set: nothing to do"); process.exit(0); }
  const apply = argv.includes("--apply");
  // A dry run needs the login too: the hand-commit check compares every commit's author with it, and without it the job's
  // own commits all look made by hand. Only --apply stops when the account cannot be read.
  const who = () => (process.env.GEL_BOT_LOGIN ? api(`users/${encodeURIComponent(process.env.GEL_BOT_LOGIN)}`) : api("user"));
  let me = null;
  if (apply) me = who();
  else try { me = who(); } catch { /* a dry run without a token still reports */ }
  const signoff = signoffFor(me);
  return { opt, gh, api, post, firstLine, notFound, read, apply, me, signoff, org: opt("org") ?? "flisk-sh", only: opt("only")?.split(",").filter(Boolean), max: parseMax(opt("max")) };
}

// Hands one org PR to the merge-green job, which merges it once every check on it passed, required or not.
export function makeSettle({ gh, tally, log = console.log }) {
  return (repo, base, prUrl) => {
    disarm(gh, prUrl);
    tally.waiting++; log(`wait  ${repo} ${prUrl} the merge-green job merges it once every check passed`);
  };
}

/**
 * While the old jobs migrate to scripts/batch.mjs (docs/batch-branch.md): the URL of the repo's open gel/batch PR when it
 * holds a commit with this job's title, else null. The old job then leaves the repo to it.
 */
export function batchCarrying(gh, api, repo, title) {
  const [pr] = JSON.parse(gh("pr", "list", "-R", repo, "--head", BATCH_BRANCH, "--state", "open", "--json", "url"));
  if (!pr) return null;
  return carries(api(`repos/${repo}/pulls/${pr.url.split("/").pop()}/commits?per_page=100`), title) ? pr.url : null;
}

/** The old job's own open PR, once gel/batch carries its change: closed, unless someone committed to it by hand. */
export function yieldToBatch({ gh, api, repo, branch, batchUrl, login, title, apply, log = console.log }) {
  log(`batch ${repo} ${batchUrl} carries this change`);
  if (!apply) return;
  const [own] = JSON.parse(gh("pr", "list", "-R", repo, "--head", branch, "--state", "open", "--json", "url"));
  if (!own) return;
  if (heldByHand(api, repo, own.url, login, title)) { log(`left  ${repo} ${own.url} has commits this job did not make, not closed`); return; }
  gh("pr", "close", own.url, "--delete-branch", "--comment", `${batchUrl} carries this change now, with GEL's other org changes for this repo.`);
  log(`close ${repo} ${own.url} (on gel/batch)`);
}

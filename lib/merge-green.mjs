import { FIXERS } from "./fixers.mjs";

// Which agent and org pull requests may merge by themselves (scripts/merge-green.mjs). No I/O, so tests can run every case.
import { changesRequested } from "./reviews.mjs";

// Merging here hands out keys, so a person merges these.
export const EXCLUDED = ["secrets"];
// The ruleset `main: trusted people only` on these repositories lets only admins merge into the default branch, so the
// flisk-gel App is refused ("the base branch policy prohibits the merge"). Org pull requests included.
export const NO_APP_MERGE = ["ship"];
// Pull requests opened before this are the backlog. It is never merged (and deployed) in one sweep: a few an hour, each
// brought up to date with its base first (backlogStep). The owner asked for this on 2026-12-20.
export const SINCE = "2026-12-20T01:45:00Z";
export const BACKLOG_PER_HOUR = 3;
// Older ones the owner named to be merged at once (2026-12-20). Every other rule still applies to them.
export const BACKLOG = ["https://github.com/flisk-sh/total-vibe-coding/pull/6", "https://github.com/flisk-sh/flisk-cli-extensions/pull/8"];
export const HOLD_LABEL = "hold";
// What the owner's agents may do, and what checks that file. In gel a person merges a change to these, so no agent widens its own limits
// with a green pull request (docs/adr/0079). The test is one of them: it is red when this list or the skip below is taken out.
export const POLICY_PATHS = ["templates/shared/agent-policy/agent-policy.jsonc", "docs/agent-policy.schema.json", "lib/agent-policy.mjs", "tests/agent-policy.test.mjs"];
// What the cloud fixer is told to do with red checks, with errors from Traces and with what visitors ran into. It works alone and may push to every repository, so a person merges a change to its
// instructions (docs/adr/0081). The test is one of them, for the reason above.
export const GUIDE_PATHS = ["docs/red-checks.md", "docs/trace-groups.md", "docs/visitor-issues.md", "tests/trace-guide.test.mjs"];
// The list of whom and what Flisk trusts (flisk-sh/connectors ADR 0174). One line in it counts on every site at once, so the owner merges a change
// to it, also one from a fork that a named approver approved.
export const TRUST_PATHS = { connectors: ["ethics/rules.json"] };
const TRUST = "a person merges a change to the list of what we trust";
/** Why these files wait for the owner, or null. `cut`: the list of files may be longer than what was read. */
export const trustHold = (repo, files, cut = false) => {
  const kept = Object.hasOwn(TRUST_PATHS, repo) ? TRUST_PATHS[repo] : [];
  if (files.some((f) => kept.includes(f))) return TRUST;
  return kept.length && cut ? `${TRUST}: too many files to see if it is among them` : null;
};
/** `gh pr view` names this many files at most, so a longer list may hide one of them. */
const FILES_SHOWN = 100;
// The branches of GEL's own org jobs. Those jobs open and move the PRs; this job is what merges them, because
// `gh pr merge --auto` waits for required checks alone. gel/fix-* has rules of its own: fixPr below.
export const ORG_JOBS = ["gel/bump-pin", "gel/safe-deploy", "gel/codeowners", "gel/endowment", "gel/deploy-event", "gel/deploy-workflow", "gel/ci-trim", "gel/dependabot-alert", "gel/bench-refresh", "gel/bench-move", "gel/flisk-files", "gel/promote-mcp-server", "gel/refresh-mcp-probe", "gel/licence", "gel/found", "gel/batch"];
/** What every branch in ORG_JOBS starts with: the merge job finds them all with one search. */
export const ORG_PREFIX = "gel/";
// A pin bump (gel/bump-pin until docs/adr/0036, now a commit on gel/batch) moves one gel SHA in GEL's own workflow files. The repo's other checks judge code it does
// not touch, so it is not held for them: only the checks the base branch's rules require (the GEL check) count. docs/adr/0014.
export const BUMP_BRANCH = "gel/bump-pin";
export const BUMP_TITLE = /^chore\(gel\): bump pin to [0-9a-f]{7,40}$/;
export const BUMP_PATHS = [".github/workflows/gel.yml", ".github/workflows/gel-fix.yml", ".github/workflows/endowment.yml", "docs/gel.json"];
// Who a commit says wrote it is the pusher's word: git takes any name, and GitHub derives the login from the email. So this
// only sorts out honest commits, and pushedOnlyBy below is what decides.
const GEL_AUTHOR = (a) => ["flisk-gel[bot]", "flisk-gel"].includes(a.login) || a.name === "GEL autofix";
// The accounts GEL pushes with, and the ones that may push to a Dependabot branch (GEL updates it and solves its conflicts).
export const GEL_PUSHERS = ["flisk-gel[bot]", "flisk-gel"];
// The account the owner's agents open their pull requests with and push from (a cloud session, a cloud task and a laptop all sign in as it).
export const AGENT_AUTHOR = "odykyi";
const DEPENDABOT_PUSHERS = ["dependabot[bot]", ...GEL_PUSHERS];
/**
 * True when only these accounts pushed to the branch since it was created, by GitHub's own record of who signed in to push.
 * pr.pushes: `repos/<repo>/activity?ref=refs/heads/<branch>`, newest first. A record that is missing, does not end at the
 * head commit or does not reach back to the branch's creation proves nothing, so it is false.
 */
export function pushedOnlyBy(pr, logins) {
  const pushes = Array.isArray(pr.pushes) ? pr.pushes : [];
  const created = pushes.findIndex((p) => p.activity_type === "branch_creation");
  return created >= 0 && Boolean(pr.headRefOid) && pushes[0].after === pr.headRefOid && pushes.slice(0, created + 1).every((p) => logins.includes(p.actor?.login));
}
/** The API path of that record, for every job that merges a gel/* branch. */
export const pushesPath = (repo, branch) => `repos/${repo}/activity?ref=${encodeURIComponent(`refs/heads/${branch}`)}&per_page=100`;
const isAgentBranch = (pr) => String(pr.headRefName ?? "").startsWith("claude/");
/** The pull requests whose verdict rests on who pushed, so the merge job reads the record for these alone. */
export const needsPushes = (pr) => pr.author?.login === DEPENDABOT || isFixPr(pr) || ORG_JOBS.includes(pr.headRefName) || isAgentBranch(pr);
export const UNPROVEN = "GitHub's push record does not show that only GEL's accounts pushed to it";
// gel/batch is rebuilt whole from the default branch, so a push by someone else is gone after GEL's next rebuild. replacedByGel
// accepts that, and only for this branch: the other jobs were not checked for what they carry over (docs/adr/0014).
const GEL_APP = "flisk-gel[bot]";
// Producers whose plan looks at the open branch (`kept`): a rebuild can copy what someone else pushed into a commit GEL signs.
// tests/merge-green-replaced.test.mjs checks lib/batch/index.mjs against this list.
export const CARRIES_OVER = ["chore(gel): refresh MCP probe and Worker usage", "chore(gel): refresh the MCP probe", "ci(gel): deploy by itself after every merge", "ci(gel): deploy through the shared deploy workflow"];
/** The pushes since the branch was made that were not GEL's, when GEL made it, replaced it after the last of them and pushed the head; else null. */
function replacedPushes(pr) {
  const pushes = Array.isArray(pr.pushes) ? pr.pushes : [];
  const created = pushes.findIndex((p) => p.activity_type === "branch_creation");
  if (created < 0 || !pr.headRefOid || pushes[0].after !== pr.headRefOid || !GEL_PUSHERS.includes(pushes[created].actor?.login)) return null;
  const since = pushes.slice(0, created + 1);
  const others = since.filter((p) => !GEL_PUSHERS.includes(p.actor?.login));
  return others.length && since.slice(0, since.indexOf(others[0])).some((p) => p.activity_type === "force_push") ? others : null;
}
/**
 * What replacedByGel needs, read only for a gel/batch that someone else pushed to and GEL then replaced; else undefined. Every
 * read names a commit, never the branch, so a push in between changes nothing here, and the merge asks for that same head.
 */
export function readReplaced({ api, repo, base, pr }) {
  const others = pr.headRefName === BATCH_BRANCH && replacedPushes(pr);
  if (!others) return undefined;
  const { total_commits, commits, merge_base_commit } = api(`repos/${repo}/compare/${encodeURIComponent(base)}...${pr.headRefOid}`);
  const shared = Object.fromEntries([...new Set(others.map((p) => p.after))].map((sha) => [sha, api(`repos/${repo}/compare/${sha}...${pr.headRefOid}`).merge_base_commit?.sha]));
  return { total: total_commits, commits, from: merge_base_commit?.sha, shared };
}
/**
 * True when GEL replaced everything someone else pushed to gel/batch. pr.replaced is readReplaced's answer. All must hold:
 * - the commits are one line from the default branch to the head, with no merge;
 * - none of them was in what someone else pushed. This is the proof: a squash merge done by a person into a branch of their own
 *   also gives a commit that names the pull request's author, GEL, with GitHub's signature;
 * - GitHub signed each one as made by the GEL App, so a commit from plain git that only names GEL is refused;
 * - none comes from a producer that reads the open branch.
 */
export function replacedByGel(pr) {
  const others = pr.headRefName === BATCH_BRANCH && replacedPushes(pr);
  const { total, commits = [], from, shared = {} } = pr.replaced ?? {};
  if (!others || !from || !commits.length || commits.length !== total || commits.at(-1).sha !== pr.headRefOid) return false;
  const line = new Set(commits.map((c) => c.sha));
  return commits.every((c, i) => c.parents?.length === 1 && c.parents[0].sha === (i ? commits[i - 1].sha : from)
      && c.author?.login === GEL_APP && c.committer?.login === "web-flow" && c.commit?.verification?.verified === true
      && !CARRIES_OVER.includes(c.commit.message.split("\n")[0]))
    && others.every((p) => shared[p.after] && !line.has(shared[p.after]));
}
/** True for a GEL pin bump nobody else touched: its branch, its title, only BUMP_PATHS, only commits GEL wrote. */
export function pinBump(pr) {
  const files = pr.files ?? [];
  const commits = pr.commits ?? [];
  return pr.headRefName === BUMP_BRANCH && BUMP_TITLE.test(pr.title ?? "") && files.length > 0 && files.every((f) => BUMP_PATHS.includes(f.path))
    && commits.length > 0 && commits.every((c) => (c.authors ?? []).length > 0 && c.authors.every(GEL_AUTHOR)) && pushedOnlyBy(pr, GEL_PUSHERS);
}
// The autofix's pull requests (docs/adr/0038): one fixer, one repository, on gel/fix-<fixer>. mcp-server stays with the
// autofix: its merge depends on whether the repository can deploy and is proved on the live server afterwards.
export const FIX_PREFIX = "gel/fix-";
export const LANDED_FIXERS = Object.keys(FIXERS).filter((n) => FIXERS[n].autoMerge && n !== "mcp-server");
const HANDED_OVER = Object.keys(FIXERS).filter((n) => !FIXERS[n].autoMerge).map((n) => FIX_PREFIX + n);
export const PERSON = "**A person merges this:**"; // the autofix writes it into a body it hands over
export const isFixPr = (pr) => LANDED_FIXERS.includes(String(pr.headRefName ?? "").replace(FIX_PREFIX, "")) && pr.headRefName.startsWith(FIX_PREFIX);
/** Why the merge job may not land this autofix pull request, or null when it may. */
export function fixHold(pr) {
  if (pr.author?.login !== "app/flisk-gel") return "the GEL App did not open it";
  if ((pr.body ?? "").includes(PERSON)) return "its text hands it to a person";
  const commits = pr.commits ?? [];
  if (!commits.length || !commits.every((c) => (c.authors ?? []).length > 0 && c.authors.every(GEL_AUTHOR))) return "someone else committed to it";
  if (!pushedOnlyBy(pr, GEL_PUSHERS)) return UNPROVEN;
  const outside = (pr.files ?? []).filter((f) => !FIXERS[pr.headRefName.slice(FIX_PREFIX.length)].allowed(f.path));
  return outside.length ? `it changes ${outside[0].path}, which this fixer may not` : null;
}
// gel/batch (scripts/batch.mjs) carries one commit per producer. When every producer in it is gelOnly, it is a pin bump by
// another name and takes the same path: only the required checks count. A producer's title goes here when it is gelOnly
// (tests/batch-merge.test.mjs checks lib/batch/index.mjs against this list).
export const BATCH_BRANCH = "gel/batch";
export const GEL_ONLY_TITLES = [BUMP_TITLE];
const GEL_ONLY_PATH = /^(\.github\/workflows\/gel[^/]*\.yml|\.github\/workflows\/endowment\.yml|docs\/gel\.json)$/;
/** True for a gel/batch PR nobody else touched whose every commit comes from a gelOnly producer and every file is GEL's own. */
export function batchGelOnly(pr) {
  const files = pr.files ?? [];
  const commits = (pr.commits ?? []).filter((c) => !RESTARTS.includes(c.messageHeadline));
  return pr.headRefName === BATCH_BRANCH && files.length > 0 && files.every((f) => GEL_ONLY_PATH.test(f.path))
    && commits.length > 0 && commits.every((c) => (c.authors ?? []).length > 0 && c.authors.every(GEL_AUTHOR) && GEL_ONLY_TITLES.some((t) => t.test(c.messageHeadline ?? "")))
    && pushedOnlyBy(pr, GEL_PUSHERS);
}
/**
 * The check names a base branch's rules require, or null when GitHub has no rules to read: on a private repository of a
 * free plan the rules API answers 403 "Upgrade to GitHub Pro". Any other error stands.
 */
export function requiredChecks(readRules) {
  let rules;
  try { rules = readRules(); } catch (e) {
    if (/Upgrade to GitHub/.test(String(e.stderr ?? e.message))) return null;
    throw e;
  }
  return rules.filter((r) => r.type === "required_status_checks").flatMap((r) => r.parameters.required_status_checks.map((c) => c.context));
}

/** Merges on the required checks alone (ADR 0014): what to call it in the log, or null. */
// The GEL guards are the one check a pin can turn red, so a pin waits for them where no rule requires them too: founder#207
// merged 12 seconds before they finished. "gel" is a repo that runs the action in its own job (brain).
export const GUARDS = /^(gel|(.+ \/ )?GEL guards)$/;
const withGuards = (required, runs) => (required.some((n) => GUARDS.test(n)) ? required : [...required, runs.find((r) => GUARDS.test(r.name))?.name ?? "gel / GEL guards"]);
export const requiredOnly = (pr) => (pinBump(pr) ? "pin bump" : batchGelOnly(pr) ? "GEL-only batch" : null);
// Checks register one by one after a push.
export const SETTLE_MS = 10 * 60_000;

/** A Dependabot or autofix pull request that would merge or update waits for a later run once its repo, or the run, had its share. */
export function capped(v, { bot, repo, bumped, max, what = "Dependabot bump" }) {
  if (!bot || v.verdict === "skip" || v.verdict === "wait" || !(bumped.has(repo) || bumped.size >= max)) return v;
  return { verdict: "hold", why: `its repository or this run already had its ${what}` };
}

const OK = ["success", "skipped", "neutral"];

/**
 * The commit statuses of a head commit. The GEL App has no "commit statuses" permission, so on a private repository its
 * read is refused; the second token reads them then. Without one the error stands: an unread status is never "passed".
 */
export function readStatuses(read, readWithToken, unreadable) {
  const refused = (e) => /Resource not accessible/.test(String(e.stderr ?? e.message));
  // an expired or revoked second token reads nothing either: it must not fail every pull request the first token cannot read
  const dead = (e) => /Bad credentials/.test(String(e.stderr ?? e.message));
  try { return read(); } catch (e) {
    if (!refused(e)) throw e;
    if (readWithToken) { try { return readWithToken(); } catch (e2) { if (!refused(e2) && !dead(e2)) throw e2; } }
    // Neither token may read statuses here. unreadable() says what to decide on instead (check runs alone), or is absent.
    if (unreadable) return unreadable();
    throw e;
  }
}

// Dependabot pull requests, backlog included, a few per run (scripts/merge-green.mjs). A runtime major stays open: it can
// pass every check and still change what the product does. pages: its deploy breaks on a stale root lock file.
export const DEPENDABOT = "app/dependabot";
export const DEPENDABOT_SKIP = ["pages"];
export const STALE_MS = 7 * 24 * 60 * 60_000; // checks older than this judged another base
// a scanner or a labeller passing says nothing about whether the code still works
const TESTS = /test|build|smoke|typecheck|\bci\b/i;
// A repository names its own jobs as it likes ("Web", "tunnel-logs"), so any other job of its workflows counts too.
const SCANNERS = /codeql|analyze \(|find languages|sonar|coderabbit|gel guards|dependency.review|label|badge|contributor/i;
export const testsCode = (r) => TESTS.test(r.name) || (r.app?.slug === "github-actions" && !SCANNERS.test(r.name));
// A new build of the same thing, with no version to compare: a Docker tag's digest, or a flisk-sh workflow's commit.
const SAME_VERSION = /\bbump \S+ from `[0-9a-f]{7,}` to `[0-9a-f]{7,}`|\bbump flisk-sh\/\S+ from [0-9a-f]{40} to [0-9a-f]{40}\b/i;

const OWN_COMMIT = /^Updates `flisk-sh\/[^`]+` from [0-9a-f]{40} to [0-9a-f]{40}\b/;

/** Why a Dependabot pull request may not merge by itself, or null when it may. */
export function dependabotHold(pr) {
  const text = `${pr.title}\n${pr.body ?? ""}`;
  const grouped = [...text.matchAll(/^Updates `[^`]+` from v?(\S+) to v?(\S+?)\.?$/gm)];
  if (!grouped.length && SAME_VERSION.test(pr.title)) return null;
  // a flisk-sh workflow's commit has no version to compare, in a group too: two hashes are not a major
  const versioned = grouped.filter(([line]) => !OWN_COMMIT.test(line));
  if (grouped.length && !versioned.length) return null;
  const bumps = grouped.length ? versioned : [...pr.title.matchAll(/\bfrom v?(\d\S*) to v?(\d\S*)/gi)];
  if (!bumps.length) return "no version change found";
  // 0.x releases break on the minor number
  const major = bumps.some(([, a, b]) => { const x = a.split("."), y = b.split("."); return x[0] !== y[0] || (x[0] === "0" && x[1] !== y[1]); });
  return major && !/\(deps-dev\)/.test(pr.title) ? "a runtime major version" : null;
}

// A job GitHub never started (billing, spending limit) says nothing about the code, and the App may not re-run jobs
// (actions: read), so the job pushes an empty commit instead: every check starts again.
export const RETRY = "ci: run the checks GitHub never started";
/** The same for a download that broke off (docs/adr/0056). */
export const RERUN = "ci: run the checks again after a failed download";
/** Every commit of the merge job that only starts the checks again. */
export const RESTARTS = [RETRY, RERUN];
export const RETRY_EVERY_MS = 6 * 60 * 60_000;

// A job that hit the 10-minute limit before it did anything useful (scoop-bucket#27: "Build pull request context" hung,
// the check stayed cancelled for two days) is retried once per head commit: a hang that comes back is the code's, not GitHub's.
const NOT_STARTED = "The job was not started";
// GitHub had no machine to give: 12 of 14 macOS jobs in run-my-agents on 2026-12-23, each ended as "cancelled" with no step run
const NO_RUNNER = "The job was not acquired by Runner";
const TIMED_OUT = "The job has exceeded the maximum execution time";

/** failed: the failed check runs of a skip verdict. notes: run id -> its annotation messages. */
export function retryDue({ pr, failed = [], notes = {}, now = Date.now() }) {
  const says = (r, text) => (notes[r.id] ?? []).some((m) => m.startsWith(text));
  if (!failed.length || !failed.every((r) => says(r, NOT_STARTED) || says(r, NO_RUNNER) || says(r, TIMED_OUT))) return false;
  const head = (pr.commits ?? []).at(-1);
  if (head?.messageHeadline !== RETRY) return true;
  // already retried: never again for a timeout, every six hours for a job GitHub did not start
  return !failed.some((r) => says(r, TIMED_OUT)) && now - Date.parse(head.committedDate) >= RETRY_EVERY_MS;
}

/**
 * May the checks of this pull request start again after a failed download? Asked only for a pull request that verdict() leaves alone
 * for its red checks (`failedRuns`), so a draft, a held one, a fork and one with changes requested never get here. Only branches of an
 * agent or of GEL, and once: a head commit that itself only started the checks again gets no second one.
 */
export const mayRerun = (pr) => (isAgentBranch(pr) || ORG_JOBS.includes(pr.headRefName) || isFixPr(pr)) && (pr.commits ?? []).length > 0 && !RESTARTS.includes(pr.commits.at(-1).messageHeadline);

/**
 * gel itself: an agent's green pull request merges only when it was tested on today's main. #581 and #587 were both green and
 * broke main together (docs/adr/0040). behind: commits main has that the branch lacks. testing: another one was updated in this
 * run, so this one waits for it instead of being tested twice.
 */
export const FRESH = ["gel"];
export const needsFresh = (v, pr, repo) => v.verdict === "merge" && FRESH.includes(repo) && isAgentBranch(pr);
export function freshStep(v, { behind, testing }) {
  if (!behind) return v;
  if (testing) return { verdict: "hold", why: "another pull request is being tested on today's main first" };
  return { verdict: "update", why: `green, but ${behind} commit${behind === 1 ? "" : "s"} behind main: tested again on today's main first` };
}

/** The newest run of each name: a run that a newer one replaced (cancelled, then re-run) says nothing about the commit. */
export function newest(runs) {
  const byName = new Map();
  for (const r of runs) {
    const key = `${r.app?.slug ?? ""}/${r.name}`;
    if (!byName.has(key) || (r.started_at ?? "") >= (byName.get(key).started_at ?? "")) byName.set(key, r);
  }
  return [...byName.values()];
}

/**
 * A SonarCloud run that was cancelled gave no verdict. It must not hold the pull request where SonarCloud cannot give one:
 * a private repository (our plan no longer analyses those), or a public one with no SonarCloud project. A failed quality
 * gate ("failure") is never dropped. projectStatus: HTTP status of the project lookup, only read for public repositories.
 */
export const cannotPass = (run, { isPublic, projectStatus }) =>
  run.app?.slug === "sonarqubecloud" && run.conclusion === "cancelled" && (isPublic === false || (isPublic === true && projectStatus === 404));

/**
 * pr: `gh pr view --json` of one pull request, with `pushes` where needsPushes(pr) and `replaced` (readReplaced). repo: its name without the owner. base: the default branch.
 * runs: check runs of the head commit. statuses: its commit statuses. required: the check names the base branch's rules
 * require, read only for a pin bump (an empty list when none, null when they cannot be read: then every check counts).
 * author: the account whose agents' claude/* pull requests merge; only it and GEL may have pushed to one.
 * Returns { verdict: "merge" | "wait" | "skip", why }.
 */
export function verdict({ pr, repo, base, runs = [], statuses = [], required = [], now = Date.now(), since = SINCE, author = AGENT_AUTHOR }) {
  const skip = (why) => ({ verdict: "skip", why });
  const wait = (why) => ({ verdict: "wait", why });
  const orgJob = ORG_JOBS.includes(pr.headRefName);
  // org PRs carry what GEL wrote, not an agent (the push record proves it below): they land in the key-holding repository too, as they always have
  if (NO_APP_MERGE.includes(repo)) return skip("its ruleset lets only a person merge");
  if (!orgJob && EXCLUDED.includes(repo)) return skip("a person merges this repository");
  const bot = pr.author?.login === DEPENDABOT;
  const backlog = !orgJob && !bot && Date.parse(pr.createdAt) < Date.parse(since) && !BACKLOG.includes(pr.url);
  if (pr.isDraft) return skip("draft");
  if ((pr.labels ?? []).some((l) => l.name === HOLD_LABEL)) return skip(`labelled ${HOLD_LABEL}`);
  if (pr.isCrossRepository) return skip("from a fork");
  if (repo === "gel" && (pr.files ?? []).some((f) => POLICY_PATHS.includes(f.path))) return skip("a person merges a change to the agent policy");
  if (repo === "gel" && (pr.files ?? []).some((f) => GUIDE_PATHS.includes(f.path))) return skip("a person merges a change to the fixer's guide");
  if (repo === "gel" && (pr.files ?? []).length >= FILES_SHOWN) return skip("a person merges this one: too many files to see if the agent policy is among them");
  const trust = trustHold(repo, (pr.files ?? []).map((f) => f.path), (pr.files ?? []).length >= FILES_SHOWN);
  if (trust) return skip(trust);
  // the branch name is all that makes it an org job's, and anyone who can push can take that name (docs/adr/0014)
  // where merging hands out keys, a push by anyone else still leaves it to a person, also after GEL replaced it
  if (orgJob && !pushedOnlyBy(pr, GEL_PUSHERS) && (EXCLUDED.includes(repo) || !replacedByGel(pr))) return skip(UNPROVEN);
  if (bot) {
    if (DEPENDABOT_SKIP.includes(repo)) return skip("Dependabot is not merged here");
    // the conflict job's merge commit is the only other thing allowed on the branch
    if ((pr.commits ?? []).some((c) => !(c.authors ?? []).every((a) => a.login === "dependabot[bot]" || a.name === "GEL autofix"))) return skip("someone else committed to it");
    if (!pushedOnlyBy(pr, DEPENDABOT_PUSHERS)) return skip("GitHub's push record does not show that only Dependabot and GEL pushed to it");
    const why = dependabotHold(pr);
    if (why) return skip(why);
  } else if (isFixPr(pr)) {
    const why = fixHold(pr);
    if (why) return skip(why);
  } else if (!orgJob) {
    // a fixer whose change is a person's to judge (docs/adr/0067): say that, or it looks forgotten
    if (HANDED_OVER.includes(pr.headRefName)) return skip("a person merges this kind of fix");
    if (!isAgentBranch(pr)) return skip("not an agent branch");
    // the pull request's author is not who pushed: anyone with write access can add a commit to an open one (docs/adr/0006)
    if (!pushedOnlyBy(pr, [author, ...GEL_PUSHERS])) return skip(`GitHub's push record does not show that only ${author} and GEL pushed to it`);
  }
  if (pr.baseRefName !== base) return skip(`goes into ${pr.baseRefName}, not ${base}`);
  if (changesRequested(pr)) return skip("changes requested");
  if (pr.mergeable === "CONFLICTING") return skip("merge conflict");

  const latest = newest(runs);
  const failedRuns = latest.filter((r) => r.status === "completed" && !OK.includes(r.conclusion));
  const settled = latest.every((r) => r.status === "completed") && !statuses.some((s) => s.state === "pending");
  const cheap = required && requiredOnly(pr);
  if (cheap) {
    const needed = withGuards(required, latest);
    const states = (name) => [
      ...latest.filter((r) => r.name === name).map((r) => (r.status !== "completed" ? "pending" : OK.includes(r.conclusion) ? "ok" : "failed")),
      ...statuses.filter((s) => s.context === name).map((s) => (s.state === "pending" ? "pending" : s.state === "success" ? "ok" : "failed")),
    ];
    const failedReq = needed.filter((n) => states(n).includes("failed"));
    // the GEL guards are red when any other check is, so every red run is handed on, not only the required ones (flisk-saas-starter#142)
    const restartable = settled && !statuses.some((s) => s.state === "failure" || s.state === "error");
    if (failedReq.length) return { ...skip(`${cheap}: required checks failed: ${failedReq.join(", ")}`), ...(restartable ? { failedRuns } : {}) };
    const waitingReq = needed.filter((n) => !states(n).includes("ok"));
    if (waitingReq.length) return wait(`${cheap}: waits for ${waitingReq.join(", ")} only`);
    if (pr.mergeable !== "MERGEABLE") return wait("GitHub is still checking for conflicts");
    return { verdict: "merge", why: `${cheap}: ${needed.join(", ")} passed, other checks not waited for` };
  }
  const failed = [
    ...failedRuns.map((r) => r.name),
    ...statuses.filter((s) => s.state === "failure" || s.state === "error").map((s) => s.context),
  ];
  if (!settled) return wait("checks running");
  // failedRuns only when no commit status failed too: a status cannot be "never started".
  if (failed.length) return { ...skip(`checks failed: ${failed.join(", ")}`), ...(failed.length === failedRuns.length ? { failedRuns } : {}) };
  if (!latest.some((r) => r.conclusion === "success") && !statuses.some((s) => s.state === "success")) return wait("no check has passed");
  const pushed = Math.max(Date.parse(pr.createdAt), ...(pr.commits ?? []).map((c) => Date.parse(c.committedDate)));
  // org PRs are one commit GEL wrote, so there is no late push to wait for
  if (!orgJob && now - pushed < SETTLE_MS) return wait("pushed less than 10 minutes ago");
  if (pr.mergeable !== "MERGEABLE") return wait("GitHub is still checking for conflicts");
  if (bot) {
    // a pull request that only moves a workflow's pin is tested by the workflows that ran on it
    const files = pr.files ?? [];
    const workflowOnly = files.length > 0 && files.every((f) => f.path.startsWith(".github/workflows/"));
    const tests = latest.filter((r) => r.conclusion === "success" && (workflowOnly || testsCode(r)));
    if (!tests.length) return skip("no test or build check passed");
    if (now - Math.max(...tests.map((r) => Date.parse(r.completed_at ?? r.started_at))) > STALE_MS) return { verdict: "update", why: "checks are over a week old" };
  }
  return { verdict: "merge", why: "every check passed", ...(backlog ? { backlog } : {}) };
}

/**
 * What to do with a green backlog pull request. used: backlog merges and updates this hour. repoTaken: one in this
 * repository already. red: failed checks on the default branch. behind: commits the base has and the branch does not.
 * Its old checks judged an old base, so a branch behind it is updated and merges once the checks pass again.
 */
export function backlogStep({ used, repoTaken, red = [], behind }) {
  if (used >= BACKLOG_PER_HOUR) return { verdict: "hold", why: `${BACKLOG_PER_HOUR} old pull requests this hour already` };
  if (repoTaken) return { verdict: "hold", why: "one old pull request per repository at a time" };
  if (red.length) return { verdict: "hold", why: `the default branch fails ${red.join(", ")}` };
  return behind > 0 ? { verdict: "update", why: `${behind} commits behind, checks run again` } : { verdict: "merge", why: "every check passed, old pull request" };
}

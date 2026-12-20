// Did the nightly autofix get through every MCP repo? The loop goes repo by repo, so a job that times out or crashes, or a
// schedule GitHub never starts, leaves the repos at the end untouched and nothing says so (2026-12-20: analytics, twice).
export const NIGHTLY_UTC = { hour: 4, minute: 41 };
// GitHub has started the 04:41 schedule 6 hours late, and the job itself may take 30 minutes.
export const GRACE_HOURS = 8;

/** Pure: the newest nightly time that should be done by now. Runs created from then on count. */
export function expectedSince(now) {
  const latest = new Date(now - GRACE_HOURS * 3600_000);
  const at = new Date(latest);
  at.setUTCHours(NIGHTLY_UTC.hour, NIGHTLY_UTC.minute, 0, 0);
  if (at > latest) at.setUTCDate(at.getUTCDate() - 1);
  return at;
}

/**
 * One mcp-server job as plan() wants it, or null when it cannot have reached anything. A job cancelled before its first step
 * has no log at all, and GitHub answers 404 for it. A job that did run but whose log is not stored yet is waited for.
 */
export function jobRecord(job, readLog) {
  if (job.conclusion === "skipped") return null;
  if (job.status !== "completed") return { status: job.status, log: "" };
  if (!job.steps?.length) return null;
  try { return { status: "completed", log: readLog(job.id) }; } catch (e) {
    if (!/HTTP 404/.test(String(e.stderr ?? e.message))) throw e;
    return { status: "log not stored yet", log: "" };
  }
}

/** Pure: the repos one mcp-server job log got to. A run stopped by the PR cap chose to leave them all. */
export function reachedIn(logText, repos) {
  if (/Stopped by the brake|Paused: GEL_PAUSE/.test(logText)) return [...repos];
  return repos.filter((r) => logText.split("\n").some((l) => l.includes(`Z - ${r}: `)));
}

/**
 * Pure: what to do for each repo. `jobs` are the mcp-server jobs since the expected nightly, as { status, log }.
 * While one is still queued or running, nothing is decided. A repo already retried MAX_ATTEMPTS times for this night (the
 * alarm counts them) is not dispatched again: its alarm stays open and the run goes red.
 */
export function plan({ repos, jobs, alarms, since }) {
  const reached = new Set(jobs.flatMap((j) => reachedIn(j.log ?? "", repos)));
  const busy = jobs.some((j) => j.status !== "completed");
  return repos.map((repo) => {
    if (reached.has(repo)) return { repo, action: "reached" };
    if (busy) return { repo, action: "wait" };
    return { repo, action: attemptsFor(alarms[repo], since) >= MAX_ATTEMPTS ? "still-missed" : "retry", attempt: attemptsFor(alarms[repo], since) + 1 };
  });
}

/**
 * One job's log through `gh api`. The runner's gh refuses a log with colour codes unless --allow-escape-sequences is given,
 * and an older gh does not know that flag.
 */
export function jobLog(gh, home, id) {
  const call = ["api", `repos/${home}/actions/jobs/${id}/logs`];
  try { return gh([...call, "--allow-escape-sequences"]); } catch (e) {
    if (!/unknown flag/i.test(String(e.stderr ?? e.message))) throw e;
    return gh(call);
  }
}

// A retry that itself dies (a cancelled run, a 429) is tried again by the next check, up to this many times a night.
export const MAX_ATTEMPTS = 3;
export const marker = (since, attempt = 1) => `<!-- night ${since.toISOString().slice(0, 10)} attempt ${attempt} -->`;
/** Pure: how many runs were already started for this night, read from the open alarm's body (0 when none or another night). */
export function attemptsFor(body, since) {
  const m = String(body ?? "").match(new RegExp(`<!-- night ${since.toISOString().slice(0, 10)}(?: attempt (\\d+))? -->`));
  return m ? Number(m[1] ?? 1) : 0;
}
// "GEL autofix stuck:" is what the daily cloud fixer reads, so a repo that stays missed gets its cause fixed.
export const missedTitle = (repo) => `GEL autofix stuck: nightly missed mcp-server in ${repo}`;

/** The repos whose docs/gel.json declares "mcp_server". Throws when the search fails: an empty list would hide every miss. */
export function declaredMcpRepos(sh) {
  return [...new Set(JSON.parse(sh("gh", ["search", "code", "mcp_server", "--owner", "flisk-sh", "--filename", "gel.json", "--json", "repository", "--limit", "100"])).map((r) => r.repository.nameWithOwner))];
}

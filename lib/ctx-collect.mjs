// What gel-ctx reads from GitHub for checks-green and deploy-delivered. `get(path)` returns parsed JSON or null, so tests pass a fake.
const OWN = /^gel\b/i; // our own job is named "GEL guards"; it cannot judge itself
// How long gel-ctx waits for the other checks. It must end well inside the job's timeout-minutes in .github/workflows/gel.yml
// (tests/ctx-wait.test.mjs): a job killed mid-wait fails the required check instead of warning about the pending one.
export const DEFAULT_WAIT_SECONDS = 360;
// A job that has not started after this long waits for a free runner, and this job holds one: waiting for it makes the queue
// longer. GEL then judges what is there (docs/adr/0033).
export const QUEUED_SECONDS = 60;
const STARTED = new Set(["in_progress", "completed"]);
const DEPLOY_NAME = /deploy|release|publish|ship/i;

async function checkRunsForCommit(get, repo, sha) {
  const path = `/repos/${repo}/commits/${sha}/check-runs?per_page=100`;
  const runs = [];
  for (let page = 1; ; page++) {
    const result = await get(`${path}&page=${page}`);
    const batch = result?.check_runs ?? [];
    runs.push(...batch);
    if (!batch.length || runs.length >= (result?.total_count ?? runs.length)) return runs;
  }
}

/**
 * The newest run of each check name per app. A run that a newer one replaced (cancelled by a newer push, or re-run) says
 * nothing about the commit: counting it made a green commit fail checks-green on its own cancelled duplicates.
 */
export function newestRuns(runs) {
  const by = new Map();
  for (const r of runs) {
    const key = `${r.app?.slug ?? ""}/${r.name}`;
    const old = by.get(key);
    if (!old || String(r.started_at ?? "") >= String(old.started_at ?? "")) by.set(key, r);
  }
  return [...by.values()];
}

export async function collectChecks(get, { repo, sha, ignore = [], waitS = 300, queuedS = QUEUED_SECONDS, pollMs = 10000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }) {
  const skip = (n) => OWN.test(n) || ignore.some((i) => String(i).toLowerCase() === String(n).toLowerCase());
  const deadline = now() + waitS * 1000;
  const seen = new Map(); // id of a job that has not started -> when it was queued
  const queuedSince = (c) => {
    if (!seen.has(c.id)) seen.set(c.id, Math.min(now(), Date.parse(c.started_at ?? "") || now()));
    return seen.get(c.id);
  };
  const noRunner = (c) => c.app?.slug === "github-actions" && !STARTED.has(c.status) && now() - queuedSince(c) >= queuedS * 1000;
  let runs = [];
  for (;;) {
    runs = newestRuns(await checkRunsForCommit(get, repo, sha));
    const pending = runs.filter((c) => c.status !== "completed" && !skip(c.name));
    if (!pending.length || now() >= deadline || pending.filter(noRunner).length) break;
    await sleep(pollMs);
  }
  const pending = runs.filter((c) => c.status !== "completed" && !skip(c.name)).map((c) => c.name);
  const statuses = ((await get(`/repos/${repo}/commits/${sha}/status`))?.statuses ?? []).filter((s) => !skip(s.context))
    .map((s) => ({ context: s.context, state: s.state === "pending" ? "pending" : s.state, description: s.description }));
  return {
    checkRuns: runs.filter((c) => !OWN.test(c.name)).map((c) => ({ name: c.name, conclusion: c.conclusion, title: c.output?.title ?? undefined, summary: c.output?.summary ? String(c.output.summary).slice(0, 600) : undefined })),
    statuses: statuses.filter((s) => s.state !== "pending"),
    checksSettled: pending.length === 0 && !statuses.some((s) => s.state === "pending"),
    pendingChecks: [...pending, ...statuses.filter((s) => s.state === "pending").map((s) => s.context)],
  };
}

// the latest finished run of each deploy-looking workflow on the default branch, with its jobs and steps
export async function collectDeployRuns(get, { repo, branch, max = 3 }) {
  const runs = (await get(`/repos/${repo}/actions/runs?branch=${encodeURIComponent(branch)}&status=completed&per_page=30`))?.workflow_runs ?? [];
  const seen = new Set();
  const out = [];
  for (const r of runs) {
    if (seen.has(r.workflow_id) || !DEPLOY_NAME.test(r.name ?? "") || !["push", "workflow_dispatch", "release", "schedule"].includes(r.event)) continue;
    seen.add(r.workflow_id);
    const jobs = (await get(`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=50`))?.jobs ?? [];
    out.push({ workflow: r.name, path: r.path, url: r.html_url, conclusion: r.conclusion, sha: r.head_sha, jobs: jobs.map((j) => ({ name: j.name, conclusion: j.conclusion, steps: (j.steps ?? []).map((s) => ({ name: s.name, conclusion: s.conclusion })) })) });
    if (out.length >= max) break;
  }
  return out;
}

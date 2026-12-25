// GitHub drops scheduled runs when it is busy: on 2026-12-20 between 22:35 and 00:19 UTC gel's 15-minute merge job, the hourly
// autofix, the 3-hourly red-defaults report and the 6-hourly pin bump did not start at all, so red PRs and red mains waited
// for hours with nobody told. The watchdog finds each workflow whose last run (any event) is older than its last expected
// cron fire plus a grace period, and the caller dispatches it. A dispatch makes a run, so the next check sees it as on time.
import { parseYaml } from "./yaml-lite.mjs";

const range = (field, lo, hi) => {
  const out = new Set();
  for (const part of field.split(",")) {
    const [body, stepS] = part.split("/");
    const step = stepS ? Number(stepS) : 1;
    let [a, b] = body === "*" ? [lo, hi] : body.split("-").map(Number);
    if (b === undefined) b = stepS ? hi : a;
    for (let v = a; v <= b; v += step) out.add(v);
  }
  return out;
};

// The newest time at or before `now` that the 5-field cron (UTC) fires. Day-of-month and day-of-week: GitHub ORs them
// when both are set, like cron. Returns null if it does not fire in the last 8 days.
export function lastFire(cron, now) {
  const [mi, ho, dom, mon, dow] = cron.trim().split(/\s+/);
  const M = range(mi, 0, 59), H = range(ho, 0, 23), D = range(dom, 1, 31), MO = range(mon, 1, 12);
  const W = new Set([...range(dow, 0, 7)].map((d) => d % 7));
  const anyD = dom === "*", anyW = dow === "*";
  const t = new Date(now);
  t.setUTCSeconds(0, 0);
  for (let i = 0; i < 8 * 24 * 60; i++, t.setUTCMinutes(t.getUTCMinutes() - 1)) {
    if (!M.has(t.getUTCMinutes()) || !H.has(t.getUTCHours()) || !MO.has(t.getUTCMonth() + 1)) continue;
    const dOk = D.has(t.getUTCDate()), wOk = W.has(t.getUTCDay());
    if (anyD && anyW ? true : anyD ? wOk : anyW ? dOk : dOk || wOk) return new Date(t);
  }
  return null;
}

// The scheduled workflows a dispatch can start: [{ file, crons }]. Text, not the parsed tree: a bare `workflow_dispatch:` has
// no value to parse.
export function scheduled(file, text) {
  let doc;
  try { doc = parseYaml(text); } catch { return null; }
  const on = doc?.on ?? doc?.[true];
  const crons = (on?.schedule ?? []).map((s) => s?.cron).filter((c) => typeof c === "string");
  if (!crons.length || !text.split("\n").some((l) => l.trimStart().startsWith("workflow_dispatch:"))) return null;
  return { file, crons };
}

// Is the workflow overdue? `lastRun` is the newest run's start (any event) or null; grace absorbs GitHub's normal delay. The
// fire that counts is the newest one older than the grace: a job due every 15 minutes always has a younger one too, and was
// never overdue while that one was looked at (2026-12-25: the quota gate did not run from 19:50 to 23:27 UTC).
export function overdue(crons, lastRun, now, graceMin = 30) {
  const late = new Date(now - graceMin * 60_000);
  const due = crons.map((c) => lastFire(c, late)).filter(Boolean).sort((a, b) => b - a)[0];
  if (!due) return false;
  return !lastRun || new Date(lastRun) < due;
}

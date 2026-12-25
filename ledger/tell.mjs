#!/usr/bin/env node
// The job in gel that talks to the ledger (.github/workflows/ledger.yml): tells it what just happened, hands it a token for one hour,
// takes the commands that wait and carries them out. It proves who it is with the token GitHub signs for the job.
// A ledger that does not answer turns this job red, and the schedule watchdog raises the alarm (scripts/ledger-health.mjs).
import { readFileSync } from "node:fs";
import { AUDIENCE } from "./identity.mjs";
import { carryOut, githubClient, runEvent } from "./hands.mjs";

const MIN = 60_000, HOME = "flisk-sh/gel";
const MERGE = "merge-green.yml";
/** The jobs that start others, how often each should have run, and how late it may be. A run's end counts as well as its start. */
export const TIMERS = {
  "merge-green.yml": { every: 15 * MIN, grace: 20 * MIN },
  "heartbeat.yml": { every: 15 * MIN, grace: 20 * MIN },
  "schedule-watchdog.yml": { every: 15 * MIN, grace: 60 * MIN },
};

/** What one GitHub event about a run means for the ledger. Runs are kept for the merge job only: the others have no slot to lose. */
export function eventsOf(run) {
  const file = run.path.split("/").pop().split("@")[0], timer = TIMERS[file], out = [], open = { public: run.repository.private === false };
  if (!timer) return out;
  const seen = runEvent(run);
  if (file === MERGE) out.push(seen);
  const ran = seen.status === "running" || (seen.status === "completed" && run.conclusion === "success");
  if (ran) out.push({ id: `beat ${seen.id}`, type: "timer.fired", timer: run.name, at: seen.at, repo: HOME, workflow: file, ...timer, url: `https://github.com/${HOME}/actions/workflows/${file}`, ...open });
  return out;
}

export function client({ env = process.env, fetcher = fetch } = {}) {
  let jwt;
  return async (path, body) => {
    if (!jwt) {
      const res = await fetcher(`${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(AUDIENCE)}`, { headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }, signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`GitHub gave no job token (${res.status})`);
      jwt = (await res.json()).value;
    }
    const res = await fetcher(`${AUDIENCE}/v1/${path}`, { method: "POST", redirect: "error", headers: { authorization: `Bearer ${jwt}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`the ledger answered ${res.status} to ${path}`);
    return res.json();
  };
}

/** Text from outside cannot start a line of its own in the log, where GitHub reads commands. */
const oneLine = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").slice(0, 300);

/**
 * What GitHub shows now for the watched jobs. GitHub starts ledger.yml for most runs, but not for one that a job started with its own
 * token, and that is how the heartbeat starts everything. So each run of this job reports what it sees, whatever it was started for.
 */
export async function look(github) {
  const lists = await Promise.all(Object.keys(TIMERS).map(async (file) => (await github("GET", `repos/${HOME}/actions/workflows/${file}/runs?per_page=30`)).workflow_runs));
  const runs = lists.flat().reverse(), events = runs.flatMap(eventsOf); // oldest first
  return { runs: events.filter((e) => e.type === "run.seen"), beats: events.filter((e) => e.type === "timer.fired") };
}

export async function main({ event, github, ledger, token, say = console.log, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const tell = async (events) => {
    const { taken, refused } = await ledger("events", { events });
    say(`told  ${events.length} event(s), ${Number(taken)} new`);
    for (const r of refused) say(`refused ${oneLine(r)}`);
  };
  const report = async () => { const { runs, beats } = await look(github); await tell([{ id: `look ${crypto.randomUUID()}`, type: "runs.compared", runs }, ...beats]); };
  if (event.workflow_run) await tell(eventsOf(event.workflow_run));
  await report();
  if (token) { await ledger("token", { token, expires: now + 58 * MIN }); say("gave  a token for one hour"); }
  const { commands } = await ledger("commands/take", {});
  let acted = false;
  for (const c of commands) {
    const { events: saw, state, result } = await carryOut(c, github);
    say(`${state.padEnd(5)} ${c.action} ${oneLine(c.args.workflow)} ${oneLine(c.args.run)} ${oneLine(result)}`);
    if (saw.length) await tell(saw);
    await ledger("commands/report", { key: c.key, state, result });
    acted ||= state === "done";
  }
  // a run this job started tells nobody either
  if (acted) { await wait(15_000); await report(); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main({ event: JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), github: githubClient({ token: process.env.GH_TOKEN }), ledger: client(), token: process.env.LEDGER_TOKEN || null });
}

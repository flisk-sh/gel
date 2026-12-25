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
  if (ran) out.push({ id: `beat ${seen.id}`, type: "timer.fired", timer: run.name, repo: HOME, workflow: file, ...timer, url: `https://github.com/${HOME}/actions/workflows/${file}`, ...open });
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

export async function main({ event, github, ledger, token, say = console.log, now = Date.now() }) {
  const events = event.workflow_run ? eventsOf(event.workflow_run) : [];
  const { taken, refused } = await ledger("events", { events });
  say(`told  ${events.map((e) => `${e.type} ${oneLine(e.status ?? e.timer)}`).join(", ") || "nothing"}: ${Number(taken)} new`);
  for (const r of refused) say(`refused ${oneLine(r)}`);
  if (token) { await ledger("token", { token, expires: now + 58 * MIN }); say("gave  a token for one hour"); }
  const { commands, compare } = await ledger("commands/take", {});
  for (const c of commands) {
    const { events: saw, state, result } = await carryOut(c, github);
    say(`${state.padEnd(5)} ${c.action} ${oneLine(c.args.workflow)} ${oneLine(c.args.run)} ${oneLine(result)}`);
    if (saw.length) await ledger("events", { events: saw });
    await ledger("commands/report", { key: c.key, state, result });
  }
  if (compare) {
    const { workflow_runs: runs } = await github("GET", `repos/${HOME}/actions/workflows/${MERGE}/runs?per_page=50`);
    // what changed a moment ago is still on its way
    const settled = runs.filter((r) => now - Date.parse(r.updated_at) > 10 * MIN).reverse();
    await ledger("events", { events: [{ id: `compare ${new Date(now).toISOString()}`, type: "runs.compared", runs: settled.map((r) => runEvent(r)) }] });
    say(`compared ${settled.length} runs`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main({ event: JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), github: githubClient({ token: process.env.GH_TOKEN }), ledger: client(), token: process.env.LEDGER_TOKEN || null });
}

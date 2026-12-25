#!/usr/bin/env node
// The job in gel that talks to the ledger (.github/workflows/ledger.yml): tells it what just happened, hands it a token for one hour,
// takes the commands that wait and carries them out. It proves who it is with the token GitHub signs for the job.
// A ledger that does not answer turns this job red, and the schedule watchdog raises the alarm (scripts/ledger-health.mjs).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { AUDIENCE } from "./identity.mjs";
import { chance } from "./chance.mjs";
import { pullState } from "./kinds.mjs";
import { carryOut, githubClient, logReader, runEvent } from "./hands.mjs";

const MIN = 60_000, HOME = "flisk-sh/gel";
const MERGE = "merge-green.yml";
/** The merge job's words for a red check. */
const RED = /checks failed: /;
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
  return { runs: events.filter((e) => e.type === "run.seen"), beats: events.filter((e) => e.type === "timer.fired"), merged: runs.filter((r) => r.path.includes(MERGE) && r.status === "completed" && r.conclusion === "success").sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0] };
}

/**
 * What the merge job said about each open pull request, from the log of one run: [{ repo, number, verdict, why }]. The last pass counts.
 * Empty when the run was for a few repositories only, because then a pull request it does not name may still be open.
 */
export function pullsIn(log) {
  const lines = log.split("\n").map((l) => l.replace(/^\S+Z /, "").trimEnd()), from = lines.findLastIndex((l) => l.startsWith("##[group]Run node scripts/merge-green.mjs"));
  if (from < 0) return [];
  const rest = lines.slice(from), found = new Map();
  if (rest.some((l) => /^ {2}ONLY: *\S/.test(l))) return [];
  for (const l of rest) {
    const m = l.match(/^(merge|update|wait|hold|skip|fail) +https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+) (.*)$/);
    if (m) found.set(`${m[2]}#${m[3]}`, { repo: m[2], number: Number(m[3]), verdict: m[1], why: m[4].replace(/^contributor: /, "") });
  }
  return [...found.values()];
}

/** The line "Waits for: ..." of a description, bold or in a list too. Not one in an example or in a hidden comment. */
export function waitsFor(text) {
  let end = null; // what closes the example or the comment that this line is in
  for (const l of text.split(/\r?\n/)) {
    const comment = l.lastIndexOf("<!--");
    if (end || comment >= 0 || l.startsWith("```")) {
      if (end) end = l.includes(end) ? null : end;
      else if (comment < 0) end = "```";
      else if (!l.includes("-->", comment)) end = "-->";
      continue;
    }
    const said = l.match(/^(?:- )?[*_]{0,2}Waits for:[*_]{0,2} (.{1,200})$/i)?.[1].replace(/[*_`]/g, "").trim();
    if (!said) continue;
    const [, what, until] = said.match(/^(.*?)(?:, until (\d{4}-\d\d-\d\dT\d\d:\d\dZ))?$/);
    if (what) return { what: what.slice(0, 120), until: Date.parse(until) || undefined };
  }
  return {};
}

/**
 * What a pull request tells about the Claude chat behind it. The link to the chat in its text is only kept as a short hash, to see which
 * pull requests belong together. sign: the last push that no bot made, or the last comment by its author. waits: a line "Waits for: ..., until <time>" in the text.
 */
export async function chatOf({ repo, number }, github) {
  const pr = await github("GET", `repos/${repo}/pulls/${number}`), text = pr.body ?? "";
  const link = text.match(/\bthread=(cmsg_\w+)/)?.[1] ?? text.match(/\bclaude\.ai\/code\/(session_\w+)/)?.[1];
  const bot = (x) => x?.type === "Bot" || /\[bot\]$|^flisk-gel$/.test(x?.login ?? "");
  // Whoever can push a branch here is trusted with what the text says. A stranger's pull request comes from a fork, and a bot such as
  // Dependabot copies the text of others.
  if (pr.head.repo?.full_name !== pr.base.repo.full_name || (bot(pr.user) && !/^flisk-gel(\[bot\])?$/.test(pr.user.login))) return {};
  const { what, until } = waitsFor(text), waits = what ? { waits: { what, ...(until ? { until } : {}) } } : {};
  if (!link) return waits;
  // a chat often commits under a name that belongs to no account, so only a push by a bot (GEL, Dependabot) is known not to be its own
  const [head, comments] = await Promise.all([github("GET", `repos/${repo}/commits/${pr.head.sha}`), github("GET", `repos/${repo}/issues/${number}/comments?per_page=100&since=${new Date(Date.parse(pr.updated_at) - 86_400_000).toISOString()}`)]);
  const signs = [pr.created_at, ...(!bot(head.author) ? [head.commit.committer.date] : []), ...comments.filter((c) => c.user?.login === pr.user.login).map((c) => c.created_at)].map((t) => Date.parse(t));
  return { chat: createHash("sha256").update(link).digest("hex").slice(0, 12), sign: Math.max(...signs), ...waits };
}

/** Why this pull request is red, when that is chance alone, or null (ledger/chance.mjs). */
export async function chanceOf({ repo, number }, github, readLog) {
  const { sha } = (await github("GET", `repos/${repo}/pulls/${number}`)).head;
  const [checks, status] = await Promise.all([github("GET", `repos/${repo}/commits/${sha}/check-runs?per_page=100`), github("GET", `repos/${repo}/commits/${sha}/status?per_page=100`)]);
  if (checks.total_count > checks.check_runs.length || status.total_count > status.statuses.length) return null; // one that is not on the page may be red
  const newest = new Map();
  for (const r of checks.check_runs) { const key = `${r.app?.slug}/${r.name}`; if ((r.started_at ?? "") >= (newest.get(key)?.started_at ?? "")) newest.set(key, r); }
  return chance({ runs: [...newest.values()], statuses: status.statuses }, async (id) => ({ job: await github("GET", `repos/${repo}/actions/jobs/${id}`), log: await readLog(repo, id) }));
}

/** The pull requests of public repositories, as one event. Private ones are left out here, so they never reach the ledger. Null: nothing to tell. */
export async function pulls(run, { github, readLog, say = () => {} }) {
  const { jobs } = await github("GET", `repos/${HOME}/actions/runs/${Number(run.id)}/jobs`);
  const all = pullsIn(await readLog(HOME, jobs[0].id));
  const open = new Map(await Promise.all([...new Set(all.map((p) => p.repo))].map(async (repo) => [repo, await github("GET", `repos/${repo}`).then((r) => r.private === false, (e) => { if (e.status === 404 || e.status === 403) return false; throw e; })])));
  const shown = await Promise.all(all.filter((p) => open.get(p.repo)).map(async (p) => ({
    ...p, public: true,
    // three reads each, so not for the many that wait for the owner or for their turn: no chat has a step to do there
    ...(["draft", "blocked", "moving"].includes(pullState(p.verdict, p.why)) ? await chatOf(p, github).catch(() => ({ unread: true })) : {}),
    // no answer is not the answer "no": the ledger then keeps what it knew
    ...(RED.test(p.why) ? await chanceOf(p, github, readLog).then((c) => ({ chance: c }), (e) => { say(`fail  cannot read why ${p.repo}#${p.number} is red: ${oneLine(e.message)}`); return {}; }) : {}),
  })));
  return shown.length ? { id: `pulls ${run.id}.${run.run_attempt ?? 1}`, type: "pulls.seen", at: Date.parse(run.updated_at), pulls: shown } : null;
}

export async function main({ event, github, readLog, ledger, token, say = console.log, now = Date.now(), wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const tell = async (events) => {
    const { taken, refused } = await ledger("events", { events });
    say(`told  ${events.length} event(s), ${Number(taken)} new`);
    for (const r of refused) say(`refused ${oneLine(r)}`);
  };
  const report = async () => { const { runs, beats, merged } = await look(github); await tell([{ id: `look ${crypto.randomUUID()}`, type: "runs.compared", runs }, ...beats]); return merged; };
  if (event.workflow_run) await tell(eventsOf(event.workflow_run));
  const merged = await report();
  // only when there can be news: the merge job ended, or a beat. The pull requests are extra, so a failure here stops nothing else.
  if (merged && readLog && (!event.workflow_run || (event.workflow_run.path.includes(MERGE) && event.workflow_run.status === "completed"))) try {
    const seen = await pulls(merged, { github, readLog, say });
    if (seen) { await tell([seen]); say(`saw   ${seen.pulls.length} open pull request(s) in public repositories`); }
  } catch (e) { say(`fail  cannot read the pull requests: ${oneLine(e.message)}`); }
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
  await main({ event: JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")), github: githubClient({ token: process.env.GH_TOKEN }), readLog: logReader({ token: process.env.GH_TOKEN }), ledger: client(), token: process.env.LEDGER_TOKEN || null });
}

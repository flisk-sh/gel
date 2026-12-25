// Carries out the ledger's commands on GitHub. It looks before it acts, because an event can be late or lost: a command that no longer
// makes sense ends as "not needed". What it saw goes back as events, so the ledger learns the truth either way (docs/adr/0053).
// It can cancel a run, start a workflow and write one comment. It cannot merge, approve, delete or change a setting.
import { chatOf } from "./chats.mjs";
import { waitEnd } from "./kinds.mjs";

export const FOOTER = "\n\n---\n_Written by the [ledger](https://github.com/flisk-sh/gel/blob/main/docs/adr/0053-a-ledger-knows-what-every-piece-of-work-waits-for.md), because this work had stopped._";

/** github(method, path, body) => parsed JSON or null. Throws an Error with `status` when GitHub refuses. */
export const githubClient = ({ token, base = "https://api.github.com", fetcher = fetch }) => async (method, path, body) => {
  const res = await fetcher(`${base}/${path}`, {
    method, signal: AbortSignal.timeout(30_000), redirect: "error",
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "flisk-sh-gel-ledger", ...(body ? { "content-type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw Object.assign(new Error(`GitHub ${method} ${path.split("?")[0]} answered ${res.status}`), { status: res.status });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};

/** The log of one job, as text. GitHub answers with an address on another host, where fetch does not send the token. */
export const logReader = ({ token, base = "https://api.github.com", fetcher = fetch }) => async (repo, job) => {
  const res = await fetcher(`${base}/repos/${repo}/actions/jobs/${Number(job)}/logs`, { signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${token}`, "user-agent": "flisk-sh-gel-ledger" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for a log`);
  return res.text();
};

/** GitHub's many words for a run that has not started. */
export const status = (r) => (r.status === "completed" ? "completed" : r.status === "in_progress" ? "running" : "waiting");
/**
 * A run as the ledger's event. `at` is when it got its slot, or got in line. The run's own times do not tell when it got the slot, so
 * without jobStart it is the time of the last change, which can only give it more time. partial: runs of this event do less than a full one.
 */
export function runEvent(r, { jobStart, partial, limit } = {}) {
  const s = status(r), created = Date.parse(r.created_at);
  return {
    id: `run ${r.id} ${r.run_attempt ?? 1} ${s}${r.conclusion ? ` ${r.conclusion}` : ""}`, type: "run.seen",
    run: `${r.id}.${r.run_attempt ?? 1}`, repo: r.repository.full_name, workflow: r.path.split("/").pop().split("@")[0], name: r.name, status: s, conclusion: r.conclusion ?? undefined,
    scope: partial && r.event === partial ? r.event : "full", partial, limit, created, url: r.html_url, public: r.repository.private === false,
    // GitHub tells nobody about a run that a job started with its own token, and those are all of this kind
    quiet: r.event === "workflow_dispatch",
    at: Date.parse(s === "running" ? jobStart ?? r.updated_at : s === "waiting" ? r.run_started_at ?? r.created_at : r.updated_at),
  };
}

const NAME = /^[\w.-]+\/[\w.-]+$/, FILE = /^[\w.-]+\.ya?ml$/;

/** One command. Returns { state, result, events }. speak: the client that may write a comment. github only reads there, and may not have that right. */
export async function carryOut({ action, args }, github, { speak = github, now = Date.now() } = {}) {
  const seen = [];
  const done = (state, result) => ({ state, result, events: seen });
  const look = async () => {
    const r = await github("GET", `repos/${args.repo}/actions/runs/${Number(String(args.run).split(".")[0])}`);
    seen.push(runEvent(r));
    return r;
  };
  try {
    if (action !== "wake" && !NAME.test(args.repo ?? "")) return done("failed", "no repository is named");
    switch (action) {
      case "look": { const r = await look(); return done("done", `it is ${r.status}`); }
      case "cancel":
      case "force-cancel": {
        const r = await look();
        if (r.status !== "in_progress") return done("not needed", `it is ${r.status}`);
        await github("POST", `repos/${args.repo}/actions/runs/${r.id}/${action}`);
        return done("done");
      }
      case "start": {
        if (!FILE.test(args.workflow ?? "")) return done("failed", "no workflow is named");
        const w = await github("GET", `repos/${args.repo}/actions/workflows/${args.workflow}`);
        if (w.state !== "active") return done("failed", `${args.workflow} is turned off`);
        const { workflow_runs: runs } = await github("GET", `repos/${args.repo}/actions/workflows/${args.workflow}/runs?per_page=20`);
        // args.partial: the kind of run that does not do all the work, so it is no reason to start none
        const other = runs.find((r) => r.status !== "completed" && r.event !== args.partial && String(r.id) !== String(args.run).split(".")[0]);
        if (other) { seen.push(runEvent(other)); return done("not needed", `run ${other.id} is ${other.status}`); }
        const { default_branch: ref } = await github("GET", `repos/${args.repo}`);
        await github("POST", `repos/${args.repo}/actions/workflows/${args.workflow}/dispatches`, { ref, ...(args.inputs ? { inputs: args.inputs } : {}) });
        return done("done");
      }
      case "wake": {
        if (!NAME.test(args.repo ?? "") || !Number.isSafeInteger(args.pr)) return done("failed", "the thread watches no pull request, so nothing can wake it");
        const pr = await github("GET", `repos/${args.repo}/pulls/${args.pr}`);
        if (args.sign !== undefined) {
          // a Claude chat (docs/adr/0061). A comment it does not need costs it a turn, so everything is read again first.
          if (pr.state !== "open") return done("not needed", "its pull request is closed");
          const seen = await chatOf({ repo: args.repo, number: args.pr }, github);
          if (!seen.chat) return done("failed", "no chat stands behind this pull request");
          if (seen.sign > args.sign) return done("not needed", "its chat was there since");
          if (seen.waits && waitEnd(seen.waits, seen.sign) > now) return done("not needed", "it says what it waits for");
          if (!speak) return done("failed", "this job got no token to write with");
        }
        if (pr.state !== "open") return done("failed", `its pull request is ${pr.merged_at ? "merged" : "closed"}`);
        await speak("POST", `repos/${args.repo}/issues/${args.pr}/comments`, { body: args.text + FOOTER });
        return done("done");
      }
      default: return done("failed", "an action these hands do not know");
    }
  } catch (e) { return done("failed", e.message); }
}

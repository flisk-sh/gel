// Trace watch (docs/adr/0044): turns the error groups of Flisk Traces into reverts and fix-list entries, with no model.
// Everything here is pure or takes its I/O as a parameter. scripts/trace-watch.mjs wires the real GitHub calls, lib/trace-read.mjs the reader.
//
// A group's text (`why`, `place`, `sample`) comes from an error message that a person may have influenced, and GEL is public. So:
// - this file never copies that text into anything it publishes: `facts()` builds a new object from fields it checks one by one;
// - the text is only tested against fixed patterns (`isCodeError`, `isAccountLimit`, `THROWN`, `knownMistake`), never passed on.

import { knownMistake } from "./trace-known.mjs";
import { afterMerge, rests } from "./trace-proof.mjs";

export const LISTED_KINDS = new Set(["error", "unexpected"]); // slow, capped and rerouted are limits and detours, not bugs (.github ADR 0006: 850 of 1,057 events were a daily limit)
export const REVERT_KIND = "error";
// Only an exception that our own code throws can be undone by a revert. A status code alone (a provider answered 502) or a timeout cannot.
const CODE_ERROR = /^(?:TypeError|ReferenceError|SyntaxError|RangeError):/;
export const isCodeError = (group) => typeof group?.why === "string" && CODE_ERROR.test(group.why) && typeof group.place === "string" && group.place.length > 0;

// The storage rows of the whole Cloudflare account, or its requests to Durable Objects, ran out: every app that keeps something fails at once, and none of them has the bug. On
// 2026-12-26 this was 16 of the 35 groups on the list, and they took the turns of the real ones (docs/adr/0080). The quota watch warns about it.
const ACCOUNT_LIMIT = /\bExceeded allowed (?:rows read or written|volume of requests) in Durable Objects free tier\b/;
export const isAccountLimit = (group) => typeof group?.why === "string" && ACCOUNT_LIMIT.test(group.why);

// The words JavaScript itself uses when code throws. Such a group is most likely a bug in the repository, so it goes first (docs/adr/0081). The
// rest is often another service that was slow or a limit that was used up, where the fixer finds nothing to change.
const THROWN = /\b(?:Type|Reference|Syntax|Range|URI)Error\b|\bURI malformed\b|\bis not (?:a function|a constructor|defined|iterable|valid JSON)\b|\bCannot (?:read|set|access|destructure)\b|\bUnexpected (?:token|end of JSON input)\b/;

const HOUR = 3_600_000;
export const LIMITS = {
  // 117 errors came in 14 days over four apps, 49 from the busiest (ADR 0006): about 3 a day. 20 events on one commit is more than a week of the
  // busiest app's normal errors, and a bug in a hot path reaches it within minutes. A rare path stays below it and is listed, not reverted.
  minEvents: 20,
  // The deploy runs when the merge lands, and a bug in a hot path shows at once. A first sighting hours later is a coincidence: a provider
  // that failed while a deploy happened to be fresh (chat deploys many times a day) would otherwise cost an innocent pull request.
  beganWithinMs: 45 * 60_000,
  skewMs: 2 * 60_000, // a merge time and a Worker's clock are not the same clock
  stillHappeningMs: 8 * HOUR, // seen again since the run before the last: a group that stopped is not reverted
  listWindowMs: 3 * 24 * HOUR, // a group last seen longer ago is not listed
  quietMs: 12 * HOUR, // not seen for this long: it stopped
  minListedMs: 12 * HOUR, // but the fixer, which comes every 6 hours, gets two looks at it first
  keepMs: 14 * 24 * HOUR, // a settled group stays in the file this long
  windowMs: 14 * 24 * HOUR, // what Traces keeps; a group that began in its first day may have begun before
  maxReverts: 1, // pull requests opened by one run
  wip: 2, // revert pull requests open at once
  maxLookups: 10, // groups looked up on GitHub in one run
};

const ID = /^[0-9a-f]{16}$/;
const APP = /^[a-z][a-z0-9-]{1,39}$/;
const REPO = /^flisk-sh\/[A-Za-z0-9._-]{1,100}$/;
const ROUTE = /^\/(?:[A-Za-z0-9._~/-]|<n>|<id>){0,60}$/; // Traces writes <n> for a number and <id> for an id
// Learn reports a course step in fixed words of its own (flisk-sh/learn src/index.js, stepRow): the product, the step and one of these ends.
// Only Learn's own Worker can send as "learn", and no learner types any of it, so this one sentence may be shown.
const STEP = /^[A-Z][A-Za-z ]{1,29}: step [a-z0-9-]{1,40} (?:failed, a learner says|could not be tried|failed in the monthly run|failed, exit <n>)$/;
const SHA = /^[0-9a-f]{7,40}$/;
const KINDS = new Set(["error", "rerouted", "slow", "unexpected", "capped", "sampled"]);
const STATES = new Set(["open", "fixing", "fixed", "ignored"]);
const when = (v) => (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v) && Number.isFinite(Date.parse(v)) ? v : null);

/**
 * The only facts about a group that may leave this job: app, repository, route, kind, count, first and last seen, the commit and the id.
 * Each is checked against a pattern; a value that does not match is replaced or the group is refused. Returns null for a group that cannot be read.
 */
export function facts(group) {
  if (!group || typeof group !== "object") return null;
  const first = when(group.first_seen), last = when(group.last_seen);
  const count = Number.isSafeInteger(group.count) && group.count > 0 ? group.count : null;
  if (!ID.test(group.id) || !APP.test(group.app) || !KINDS.has(group.kind) || !first || !last || !count) return null;
  const commits = Array.isArray(group.commits) ? group.commits : [];
  const shas = commits.map((c) => (SHA.test(c?.sha) ? c.sha : null));
  return {
    id: group.id,
    app: group.app,
    repo: REPO.test(group.repo) ? group.repo : null,
    route: ROUTE.test(group.route) ? group.route : "(route not shown)",
    kind: group.kind,
    says: group.app === "learn" && STEP.test(group.why) ? group.why : null,
    known: knownMistake(group),
    threw: typeof group.why === "string" && THROWN.test(group.why),
    state: STATES.has(group.state) ? group.state : "open",
    count,
    first,
    last,
    // The newest commit the group was seen on, or none.
    commit: shas.filter(Boolean).at(-1) ?? null,
    commits: commits.map((c, i) => ({ sha: shas[i], count: Number.isSafeInteger(c?.count) ? c.count : 0, first: when(c?.first), last: when(c?.last) })),
  };
}

const minute = (iso) => iso.slice(0, 16) + "Z";
/** In a line of the fix list: this group goes before the others (lib/red-defaults.mjs inTurn). */
export const THREW = "Our own code threw it.";
/** The line the fix list shows for a group, built only from `facts()`. again: the pull request that was merged for it and did not help. */
export const entryText = (f, again) => `Trace group ${f.id}: ${f.app} ${f.route} ${f.kind}, ${f.count} events, first ${minute(f.first)}, last ${minute(f.last)}, commit ${f.commit ? f.commit.slice(0, 7) : "unknown"}. ${f.says ? `${f.says}. The lab's command is in flisk-sh/learn, content/labs. Judge what the command answers, not that it answers: a mistake that an open issue of this repository names is the bug.` : `The error text is in ${NOTES.repo}, branch ${NOTES.branch}, ${NOTES.file}; do not copy it into a public place.`}${f.known ? ` Looks like a known mistake: ${f.known}, see docs/trace-groups.md of flisk-sh/gel.` : ""}${f.threw ? ` ${THREW}` : ""}${again ? ` It came back after ${again}: read that one first and look for another cause.` : ""}`;

/** Where the text of the listed groups goes, for the one who fixes them. That repository is private (docs/adr/0048). */
export const NOTES = { repo: "flisk-sh/.github-private", branch: "trace-notes", file: "trace-notes.json" };
const short = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : null);
/** { "<group id>": { repo, app, route, kind, why, place, detail, status, commits } } for the groups that are on the fix list. */
export function notesOf(groups, listed) {
  const notes = {};
  for (const g of groups ?? []) if (listed.has(g?.id) && ID.test(g.id)) notes[g.id] = { repo: g.repo, app: g.app, route: g.route, kind: g.kind, why: short(g.why, 300), place: short(g.place, 200), detail: short(g.sample?.detail, 200), status: Number.isInteger(g.sample?.status) ? g.sample.status : null, commits: (g.commits ?? []).slice(-5).map((c) => c?.sha ?? null) };
  return notes;
}

/**
 * What to do with one group, from the group alone: { action: "skip" | "list" | "candidate", why, f }.
 * "candidate" is a group that began with a deploy; github still has to agree (revertCheck).
 */
export function classify(group, now, limits = LIMITS) {
  const f = facts(group);
  if (!f) return { action: "skip", why: "the group could not be read" };
  if (!LISTED_KINDS.has(f.kind)) return { action: "skip", why: `kind ${f.kind} is a limit or a detour, not a bug`, f };
  if (f.state !== "open") return { action: "skip", why: `marked ${f.state} in Traces`, f };
  if (isAccountLimit(group)) return { action: "skip", why: "the account's storage rows ran out: not this app's bug", f, limit: true };
  if (group.cause?.type === "limit") return { action: "skip", why: "Traces says a free limit ran out: not this app's bug", f };
  if (!f.repo) return { action: "skip", why: `app ${f.app} has no repository in Traces`, f };
  const age = now - Date.parse(f.last);
  if (age > limits.listWindowMs) return { action: "skip", why: "not seen for days", f, old: true };
  const only = f.commits.length === 1 ? f.commits[0] : null;
  // Cloudflare's own logs (flisk-sh/connectors ADR 0152) come up to an hour late, so "began at the deploy" cannot be told from them.
  const begun = group.source !== "cloudflare" && only?.sha && only.first === f.first
    && f.kind === REVERT_KIND && isCodeError(group)
    && only.count >= limits.minEvents
    && age <= limits.stillHappeningMs
    && Date.parse(f.first) > now - limits.windowMs + 24 * HOUR; // none before it: the first day of what Traces keeps may hide an older start
  return begun ? { action: "candidate", why: `a code error that began on commit ${only.sha.slice(0, 7)}`, f, sha: only.sha } : { action: "list", why: "not a deploy's doing, or too little to tell", f };
}

/**
 * Does GitHub agree that this commit is a merged pull request that can be undone? commit: { date } | null. pulls: the pull requests of the
 * commit. Returns { ok: true, pr } or { ok: false, why }.
 */
export function revertCheck({ f, sha, commit, pulls, defaultBranch, limits = LIMITS }) {
  if (!commit) return { ok: false, why: "the commit is not in the repository" };
  const merged = Date.parse(commit.date), first = Date.parse(f.first);
  if (!Number.isFinite(merged)) return { ok: false, why: "the commit has no date" };
  if (first < merged - limits.skewMs) return { ok: false, why: "the error was there before the commit" };
  if (first - merged > limits.beganWithinMs) return { ok: false, why: "the error began long after the merge" };
  const pr = (pulls ?? []).find((p) => p.merged_at && p.base?.ref === defaultBranch && typeof p.merge_commit_sha === "string" && p.merge_commit_sha.startsWith(sha));
  if (!pr) return { ok: false, why: "the commit is not the merge of one pull request" };
  if (/^Revert\b/i.test(pr.title ?? "")) return { ok: false, why: "the commit is itself a revert" };
  if (pr.marked) return { ok: false, why: "a revert was opened for it already" };
  return { ok: true, pr };
}

export const MARK = "<!-- gel-trace-watch -->";
/** The comment on the pull request that was reverted: facts only. */
export const revertComment = (f, revertUrl) => `${MARK}\nGEL Trace watch reverted this: error group \`${f.id}\` (app ${f.app}, route \`${f.route}\`) began with this commit (${f.commit.slice(0, 7)}), ${f.count} events between ${minute(f.first)} and ${minute(f.last)}. Revert: ${revertUrl}. The error text is on traces.flisk.si, behind the admin sign-in.`;

/** The file the fix list reads: only while it is fresh (as brokenSites for the site watch). */
export function tracedRepos(json, now = Date.now(), maxAgeMs = 24 * HOUR) {
  try { const d = JSON.parse(json); return now - Date.parse(d.at) <= maxAgeMs ? d.repos ?? {} : {}; } catch { return {}; }
}

/** The history of a previous run, or empty. */
export function previousOf(json) {
  try { const d = JSON.parse(json); return d && typeof d.groups === "object" && d.groups ? d.groups : {}; } catch { return {}; }
}

/**
 * One run. groups: what Traces answered. previous: the history of the run before. io: { commit, pulls, defaultBranch, mergedSince, prState, mergedAt, fixOf, look, revert, comment }.
 * Returns { out: { at, repos, groups }, log: [line] }. It never throws for one group: a failed lookup lists the group instead.
 */
export async function plan({ groups, previous = {}, now = Date.now(), io, dry = false, limits = LIMITS, openReverts = 0 }) {
  const log = [];
  const at = new Date(now).toISOString();
  const history = {};
  const listed = new Map(); // repo -> [entry text]
  const limited = [];
  let looked = 0, opened = 0;
  const { allow } = budgetFor(limits, openReverts);
  const taken = new Set(Object.values(previous).map((h) => h?.of).filter(Boolean)); // pull requests already reverted

  for (const g of groups) {
    const c = classify(g, now, limits);
    if (!c.f) { log.push(`skip ${String(g?.id ?? "?").slice(0, 16).replace(/[^0-9a-f]/g, "")}: ${c.why}`); continue; }
    const was = previous[c.f.id];
    const followed = was?.status === "fixing" || was?.status === "checking" || (was?.status === "reverting" && c.old);
    if (c.action === "skip" && !(c.old && followed)) {
      if (c.limit) limited.push(c.f);
      log.push(`skip ${c.f.id}: ${c.why}`);
      if (was && was.how !== "marked" && c.f.state !== "open") { history[c.f.id] = { ...was, status: "done", doneAt: at, how: "marked" }; log.push(`done ${c.f.id}: marked ${c.f.state} in Traces`); }
      continue;
    }
    // What the fixer wrote down about it. "same" follows the group it names, in its fix and in its look.
    const own = await ask(io.look, c.f.id);
    const other = own?.verdict === "same" ? own.as : null;
    const look = other ? await ask(io.look, other) : own;
    // The fixer names its branch after the group (docs/adr/0048): an open pull request is waited for. A merged one ends the group when the error
    // stayed away long enough after it (docs/adr/0081); seen again, it is listed with the pull request that did not help.
    const fix = await fixFor(io, c.f, other, look?.pr);
    // "GitHub did not answer" is not "there is none": what is known stays, or the fixer is sent after a bug that is being dealt with.
    if ((fix === UNKNOWN && (was?.status === "fixing" || was?.status === "checking")) || (own === UNKNOWN || look === UNKNOWN) && was?.status === "looked") { history[c.f.id] = was; log.push(`keep ${c.f.id}: GitHub did not answer`); continue; }
    if (fix?.state === "open") { history[c.f.id] = { repo: c.f.repo, since: was?.since ?? at, last: c.f.last, status: "fixing", pr: fix.url }; log.push(`wait ${c.f.id}: ${fix.url} is open`); continue; }
    const revert = was?.status === "reverting" || was?.how === "reverted" ? was.pr : was?.again;
    const merged = fix?.merged_at ?? (revert && io.mergedAt ? await io.mergedAt(revert).catch(() => null) : null);
    const pr = fix?.merged_at ? fix.url : revert;
    const proof = merged ? afterMerge(c.f, merged, now) : null;
    if (proof && proof.is !== "back") {
      // Proven stays proven: Traces forgets old events, so the usual pause would come out differently later.
      if (was?.status === "done" && was.pr === pr) { history[c.f.id] = { ...was, last: c.f.last }; continue; }
      const how = fix?.merged_at ? "fixed" : "reverted";
      history[c.f.id] = { repo: c.f.repo, since: was?.since ?? at, last: c.f.last, pr, mergedAt: merged, ...(was?.of && { of: was.of }),
        ...(proof.is === "proven" ? { status: "done", doneAt: was?.status === "done" ? was.doneAt : at, how } : { status: "checking", until: proof.until, how }) };
      if (proof.is === "proven" ? was?.status !== "done" : was?.status !== "checking") log.push(proof.is === "proven" ? `done ${c.f.id}: ${how} by ${pr}, and not seen since` : `check ${c.f.id}: ${pr} is merged, the error has to stay away until ${minute(proof.until)}`);
      continue;
    }
    const again = proof ? pr : was?.status === "open" ? was.again : undefined;
    // A look counts when it is younger than the fix that did not help, and not when the group was listed again in spite of it: the error had
    // become louder, and the look knows nothing of that.
    const overruled = was?.status === "open" && was.lookedAt && was.lookedAt === look?.at;
    const failed = Boolean(proof) && look?.pr === pr; // the look says that this pull request repaired it, and the error came back
    if (look?.verdict && look.verdict !== "same" && !overruled && !failed && !(merged && Date.parse(look.at) < Date.parse(merged))) {
      const before = was?.lookedAt === look.at ? was.before : c.f.count;
      if (rests(look, c.f, before, now)) {
        history[c.f.id] = { repo: c.f.repo, since: was?.since ?? at, last: c.f.last, status: "looked", verdict: look.verdict, lookedAt: look.at, before, ...(other && { as: other }) };
        if (was?.lookedAt !== look.at) log.push(`rest ${c.f.id}: looked at, ${look.verdict}`);
        continue;
      }
    }
    if (c.action === "skip") continue; // not seen for days and nothing to follow: settled below
    // Settled and not seen since: it stays settled. Without this it went back on the list on the next run, and off it on the one after that.
    // A mark that a person took back ("marked", and open again now) is listed.
    if ((was?.status === "done" || was?.status === "quiet") && was.how !== "marked" && Date.parse(c.f.last) <= Date.parse(was.last)) { history[c.f.id] = was; continue; }
    // A group that was listed and has been quiet since is settled below, not listed again. A report from a course is made once, so silence
    // says nothing about it: it stays on the list for as long as the list looks back.
    const listedAt = was?.status === "open" ? was.listedAt ?? was.since : at;
    if (!c.f.says && was?.status === "open" && now - Date.parse(c.f.last) >= limits.quietMs && now - Date.parse(listedAt) >= limits.minListedMs) continue;
    // A revert was opened before: wait for it, then fall back to the list if it was closed and the error is still there.
    if (was?.status === "reverting" && !again) {
      const state = await io.prState(was.pr).catch(() => "open");
      if (state === "open" || state === "merged") { history[c.f.id] = was; log.push(`wait ${c.f.id}: revert ${was.pr} is ${state}`); continue; }
      log.push(`list ${c.f.id}: the revert ${was.pr} was closed`);
    } else if (c.action === "candidate" && looked < limits.maxLookups) {
      looked++;
      const verdict = await checkOnGithub(c, io, limits, taken).catch((e) => ({ ok: false, why: `GitHub did not answer: ${String(e?.message ?? e).split("\n")[0].slice(0, 80)}` }));
      if (!verdict.ok) log.push(`list ${c.f.id}: no revert, ${verdict.why}`);
      else if (opened >= allow) log.push(`list ${c.f.id}: a revert is due but ${allow === 0 ? `${openReverts} revert pull requests are open (cap ${limits.wip})` : `this run opened ${limits.maxReverts}`}`);
      else if (dry) { log.push(`dry ${c.f.id}: would revert ${c.f.repo}#${verdict.pr.number}`); }
      else {
        const url = await io.revert(c.f.repo, verdict.pr).catch((e) => { log.push(`list ${c.f.id}: the revert failed: ${String(e?.message ?? e).split("\n")[0].slice(0, 80)}`); return null; });
        if (url) {
          opened++;
          await io.comment(verdict.pr.url, revertComment(c.f, url)).catch(() => {});
          taken.add(verdict.pr.url);
          history[c.f.id] = { repo: c.f.repo, since: was?.since ?? at, last: c.f.last, status: "reverting", pr: url, of: verdict.pr.url };
          log.push(`revert ${c.f.id}: ${url}`);
          continue;
        }
      }
    }
    // The fix list: one entry for the group.
    (listed.get(c.f.repo) ?? listed.set(c.f.repo, []).get(c.f.repo)).push({ f: c.f, text: entryText(c.f, again) });
    history[c.f.id] = { repo: c.f.repo, since: was?.since ?? at, listedAt, last: c.f.last, status: "open", ...(again && { again }), ...(was?.of && { of: was.of }), ...(was?.lookedAt && { lookedAt: was.lookedAt }) };
    if (!was || was.status !== "open") log.push(`list ${c.f.id}: ${c.f.repo}, ${c.why}`);
  }

  if (limited.length) log.push(`::notice::${limited.length} groups in ${new Set(limited.map((f) => f.app)).size} apps are one cause, the account's free limit for Durable Objects ran out, last at ${minute(limited.reduce((last, f) => (f.last > last ? f.last : last), ""))}. See the quota watch.`);

  // Groups of the run before that are not listed now: they stopped, or were marked, or Traces no longer holds them.
  for (const [id, was] of Object.entries(previous)) {
    if (history[id] || !ID.test(id)) continue;
    // Traces no longer holds it, so it was not seen for two weeks: the merge has proven itself, whatever its count was.
    if (was.status === "checking") { history[id] = now >= Date.parse(was.until) ? { ...was, status: "done", doneAt: at } : was; continue; }
    if (was.status === "looked") { if (now - Date.parse(was.lookedAt) < limits.keepMs) history[id] = was; continue; }
    if (was.status === "done" || was.status === "quiet") { if (now - Date.parse(was.doneAt ?? was.last) < limits.keepMs) history[id] = was; continue; }
    if (was.status === "reverting") {
      const state = await io.prState(was.pr).catch(() => "open");
      history[id] = state === "merged" ? { ...was, status: "done", doneAt: at, how: "reverted" } : state === "open" ? was : { ...was, status: "quiet", doneAt: at };
      if (state === "merged") log.push(`done ${id}: reverted by ${was.pr}`);
      continue;
    }
    const quiet = now - Date.parse(was.last) >= limits.quietMs;
    if (!quiet) { history[id] = was; continue; } // too soon to say; keep it, not listed
    const changed = await io.mergedSince(was.repo, was.last).catch(() => false);
    history[id] = changed ? { ...was, status: "done", doneAt: at, how: "stopped after a merge" } : { ...was, status: "quiet", doneAt: at };
    log.push(`${changed ? "done" : "quiet"} ${id}: not seen since ${minute(was.last)}${changed ? ", and the repository changed after that" : ""}`);
  }
  // The fixer takes at most three groups of a repository in a run: what our own code threw first, then the most frequent.
  const lines = (list) => list.sort((a, b) => b.f.threw - a.f.threw || b.f.count - a.f.count).map((x) => x.text);
  return { out: { at, repos: Object.fromEntries([...listed].sort(([a], [b]) => a.localeCompare(b)).map(([repo, list]) => [repo, lines(list)])), groups: history }, log };
}

const UNKNOWN = Symbol("GitHub did not answer");
const ask = async (fn, ...args) => (fn ? fn(...args).catch(() => UNKNOWN) : null);

/**
 * The pull request for the group itself or for the group with the same cause: an open one first, then the newest merged one. claimed: the one
 * that a look names, whatever its branch is called. It counts only when GitHub says that it is merged, and then has to prove itself like ours.
 */
async function fixFor(io, f, other, claimed) {
  const mergedAt = claimed ? await ask(io.mergedAt, claimed) : null;
  const found = [await ask(io.fixOf, f.repo, f.id), other ? await ask(io.fixOf, f.repo, other) : null,
    typeof mergedAt === "string" ? { state: "closed", url: claimed, merged_at: mergedAt } : mergedAt];
  if (found.includes(UNKNOWN)) return UNKNOWN;
  const fixes = found.filter(Boolean);
  return fixes.find((x) => x.state === "open") ?? fixes.sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))[0] ?? null;
}

function budgetFor(limits, openReverts) {
  const room = Math.max(0, limits.wip - openReverts);
  return { allow: Math.min(limits.maxReverts, room) };
}

async function checkOnGithub(c, io, limits, taken) {
  const [commit, branch] = await Promise.all([io.commit(c.f.repo, c.sha), io.defaultBranch(c.f.repo)]);
  const pulls = (commit ? await io.pulls(c.f.repo, c.sha) : []).map((p) => ({ ...p, marked: taken.has(p.url) }));
  return revertCheck({ f: c.f, sha: c.sha, commit, pulls, defaultBranch: branch, limits });
}

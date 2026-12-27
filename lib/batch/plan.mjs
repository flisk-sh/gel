// How scripts/batch.mjs puts the changes of several producers on one branch (docs/batch-branch.md). No I/O, so tests can
// run every case.
//
// A producer is a module in lib/batch/<name>.mjs whose default export is
//   { name, title, gelOnly, stays?, due(now), plan(ctx), setup?(ctx), urgent?(state) }
// - title: the headline of the commit it writes, a string or a RegExp when it changes from run to run (the pin's SHA).
// - gelOnly: true when it writes only .github/workflows/gel*.yml, endowment.yml or docs/gel.json (lib/merge-green.mjs).
// - stays: true when gel/batch is the only place its change is written, so the red-twice rule never takes it off (ADR 0036).
// - due(now): false outside the producer's hours. A producer that is not due is still planned on a repo whose branch
//   already holds its commit, so a rebuild never drops a change because of the clock.
// - setup(ctx): once per run, before any repo; what it returns is ctx.state in plan. A throw leaves the producer out of the run.
// - urgent(state): the full names of the repos to take first, so --max never leaves them for a later run.
// - plan(ctx): for one repo, against its default branch as ctx.read sees it, which includes the files the producers before
//   it planned. ctx.kept(path), when set, reads a file from the open branch that holds this producer's commit. Returns { files: [{ path, content, base64?, mode? }], body, label, title?, message?, notes? } or { skip: "why", held?: "why" }.
//   held: the repo needs this change and cannot take it until a person acts there; the run raises an alarm (lib/held.mjs).
//   mode: git's file mode, when it is not 100644 (a script that can run).
//   base64: the bytes of a file that is not text (an image); content is then those bytes read as UTF-8, only to compare.

export const BRANCH = "gel/batch";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const source = (t) => (t instanceof RegExp ? t.source.replace(/^\^/, "").replace(/\$$/, "") : escape(t));

/** One RegExp that matches the commit headline of every producer, for heldByHand. */
export const titlesRe = (producers) => new RegExp(`^(?:${producers.map((p) => source(p.title)).join("|")})$`);

/** Does this headline come from the producer? */
export const madeBy = ({ title }, headline) => (title instanceof RegExp ? title.exec(headline)?.[0] === headline : title === headline);

/**
 * The producers to plan for one repo. skip: names turned off (GEL_BATCH_SKIP), onlyNames: --only-producer (also runs one that
 * is not due), headlines: the commit headlines the open branch holds. A producer whose commit is on the branch is always
 * planned, also when onlyNames leaves it out: the branch is rebuilt whole, so what is not planned is lost.
 */
export function pickProducers(producers, { now = new Date(), skip = [], onlyNames, headlines = [] } = {}) {
  return producers.filter((p) => {
    if (skip.includes(p.name) && !p.stays) return false;
    if (headlines.some((h) => madeBy(p, h))) return true;
    return onlyNames?.length ? onlyNames.includes(p.name) : p.due(now);
  });
}

/** The repos in the order the run takes them: the ones a producer calls urgent first, else as given. states: name -> setup result. */
export function urgentFirst(repos, producers, states, org) {
  const urgent = new Set(producers.flatMap((p) => [...(p.urgent?.(states.get(p.name)) ?? [])]));
  const is = (r) => urgent.has(`${org}/${r.name}`);
  return [...repos.filter(is), ...repos.filter((r) => !is(r))];
}

/**
 * The repos by name, starting up to `max` further on in every 6-hour window (the schedule of batch.yml). `gh repo list` puts the last pushed
 * repo first and a merged batch PR is a push, so in that order --max gave every run to the same 25 repos and never reached the rest.
 * The step shares no factor with the number of repos, so every repo is first at some time: urgent repos that fill places, or a run
 * GitHub dropped, cannot leave out the same ones every round.
 */
export function inTurn(repos, now, max) {
  const byName = [...repos].sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!Number.isFinite(max) || !byName.length) return byName;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let step = max;
  while (gcd(step, byName.length) > 1) step--;
  const start = (Math.floor(now.getTime() / (6 * 3600_000)) * step) % byName.length;
  return [...byName.slice(start), ...byName.slice(0, start)];
}

/** A reader that sees `files` (path -> content) on top of `read`. */
export const overlay = (read, files) => (path) => (files.has(path) ? files.get(path) : read(path));

/**
 * Plans every producer for one repo, in order, each on top of the files the ones before it planned.
 * Returns { planned: [{ producer, title, label, body, message, files }], skipped: [{ name, why }], failed: [{ name, error }] }.
 * A producer that throws is left out of this repo; the others still land.
 */
export async function planRepo(producers, ctx) {
  const files = new Map();
  const planned = [], skipped = [], failed = [];
  for (const producer of producers) {
    let out;
    // kept: reads a file as the open branch holds it, only for a producer whose commit is on it. A producer that measures
    // something (new timestamps every time) reuses that, or each run would force-push and run CI again.
    const kept = ctx.readBranch && ctx.headlines?.some((h) => madeBy(producer, h)) ? ctx.readBranch : undefined;
    try { out = await producer.plan({ ...ctx, kept, read: overlay(ctx.read, files), state: ctx.states?.get(producer.name) }); }
    catch (e) { failed.push({ name: producer.name, error: String(e.stderr ?? e.message).split("\n")[0] }); continue; }
    if (!out || out.skip) { skipped.push({ name: producer.name, why: out?.skip ?? "nothing to do", ...(out?.held ? { held: out.held } : {}) }); continue; }
    const changed = out.files.filter((f) => f.content !== overlay(ctx.read, files)(f.path));
    if (!changed.length) { skipped.push({ name: producer.name, why: "nothing to change" }); continue; }
    for (const f of changed) files.set(f.path, f.content);
    const title = out.title ?? producer.title;
    if (typeof title !== "string") throw new Error(`${producer.name}: plan must return a title when the producer's title is a RegExp`);
    planned.push({ producer, title, label: out.label ?? producer.name, body: out.body ?? "", message: out.message ?? "", files: changed, notes: out.notes ?? [] });
  }
  return { planned, skipped, failed };
}

/** The files the branch ends with: path -> content, the last producer's content where two wrote one file. */
export const finalFiles = (planned) => new Map(planned.flatMap((p) => p.files.map((f) => [f.path, f.content])));

/** The paths a branch changes, from GitHub's compare. A file it calls renamed is two paths: the new one written, the old one removed. */
export const comparedPaths = (files) => files.flatMap((f) => (f.status === "renamed" ? [f.filename, f.previous_filename] : [f.filename]));

/**
 * Does the branch already hold exactly these files? branchPaths: the files it changes against the default branch (null when
 * there is no branch), readBranch(path): a file's content on the branch. Only then is the force push left out.
 */
export function sameFiles(final, branchPaths, readBranch) {
  if (!branchPaths) return false;
  if (branchPaths.length !== final.size || !branchPaths.every((p) => final.has(p))) return false;
  return [...final].every(([path, content]) => readBranch(path) === content);
}

/** The PR title, listing what it carries. */
export const prTitle = (planned) => `chore(gel): batched changes (${planned.map((p) => p.label).join(", ")})`;

/** The PR body: one section per producer. */
export const prBody = (planned, marks = { red: {}, out: [] }) => [
  `GEL's org changes for this repo, one commit each, on one branch so CI runs once for all of them ([flisk-sh/gel docs/batch-branch.md](https://github.com/flisk-sh/gel/blob/main/docs/batch-branch.md)).`,
  allGelOnly(planned)
    ? "Every change here is in GEL's own files, so the merge job merges it once the required checks passed (ADR 0014)."
    : "Some change here is outside GEL's own files, so the merge job waits for every check.",
  ...planned.map((p) => `## ${p.title}\n\n${p.body}`.trim()),
  ...(marks.out.length ? [`Left the batch for this repo after this PR went red ${OUT_AFTER} times with them in it, and open on their own branch again: ${marks.out.map((n) => `\`${n}\``).join(", ")}.`] : []),
  "Opened by `scripts/batch.mjs` (the `Batch org changes` workflow in flisk-sh/gel), which runs every 6 hours and rebuilds this branch from the default branch each time. A commit pushed here by hand stops that: the branch is then left alone.",
  writeMarks(marks),
].join("\n\n");

export const allGelOnly = (planned) => planned.length > 0 && planned.every((p) => p.producer.gelOnly);

/** Does a branch with these commits (as the pulls API lists them) hold a commit with this title? Old jobs ask before they act. */
export const carries = (commits, title) => commits.some((c) => madeBy({ title }, c.commit.message.split("\n")[0]));

// One red producer must not hold the rest (docs/batch-branch.md). The batch PR's body keeps, in a hidden marker, the red head
// commits it has seen and the producers that left the batch for this repo. The marker lives as long as the PR.
const MARK = /<!-- gel-batch (\{.*?\}) -->/s;
export const OUT_AFTER = 2;

/** The marker of a batch PR body: { red: { sha: [producer names] }, out: [names] }. */
export function readMarks(body) {
  try { const m = MARK.exec(body ?? ""); const v = m ? JSON.parse(m[1]) : {}; return { red: v.red ?? {}, out: v.out ?? [] }; }
  catch { return { red: {}, out: [] }; }
}
export const writeMarks = (marks) => `<!-- gel-batch ${JSON.stringify(marks)} -->`;

/** The failed checks of a head commit, newest run of each name. Cancelled and skipped runs are not red. */
export const redChecks = (runs) => runs.filter((r) => r.status === "completed" && ["failure", "timed_out", "startup_failure", "action_required"].includes(r.conclusion)).map((r) => r.name);

/**
 * The producers a red head counts against: the ones that are not gelOnly, since a pin or another gelOnly change can only
 * turn the GEL check red. When every producer on the head is gelOnly, all of them. Never one that stays: it has no branch of
 * its own to leave to.
 */
export const suspects = (inHead) => { const own = inHead.filter((p) => !p.gelOnly); return (own.length ? own : inHead).filter((p) => !p.stays).map((p) => p.name); };

/**
 * Records a red head and says who leaves: a producer that was a suspect on OUT_AFTER different red heads. Returns
 * { marks, left: [names that leave now] }. A head already recorded counts once, however many runs see it.
 */
export function noteRed(marks, sha, names) {
  const red = sha in marks.red ? marks.red : { ...marks.red, [sha]: names };
  const count = (n) => Object.values(red).filter((ns) => ns.includes(n)).length;
  const left = [...new Set(Object.values(red).flat())].filter((n) => !marks.out.includes(n) && count(n) >= OUT_AFTER);
  return { marks: { red, out: [...marks.out, ...left] }, left };
}

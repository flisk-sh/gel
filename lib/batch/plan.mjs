// How scripts/batch.mjs puts the changes of several producers on one branch (docs/batch-branch.md). No I/O, so tests can
// run every case.
//
// A producer is a module in lib/batch/<name>.mjs whose default export is
//   { name, title, gelOnly, due(now), plan(ctx), setup?(ctx) }
// - title: the headline of the commit it writes, a string or a RegExp when it changes from run to run (the pin's SHA).
// - gelOnly: true when it writes only .github/workflows/gel*.yml, endowment.yml or docs/gel.json (lib/merge-green.mjs).
// - due(now): false outside the producer's hours. A producer that is not due is still planned on a repo whose branch
//   already holds its commit, so a rebuild never drops a change because of the clock.
// - setup(ctx): once per run, before any repo; what it returns is ctx.state in plan. A throw leaves the producer out of the run.
// - plan(ctx): for one repo, against its default branch as ctx.read sees it, which includes the files the producers before
//   it planned. Returns { files: [{ path, content }], body, label, title?, message?, notes? } or { skip: "why" }.

export const BRANCH = "gel/batch";

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const source = (t) => (t instanceof RegExp ? t.source.replace(/^\^/, "").replace(/\$$/, "") : escape(t));

/** One RegExp that matches the commit headline of every producer, for heldByHand. */
export const titlesRe = (producers) => new RegExp(`^(?:${producers.map((p) => source(p.title)).join("|")})$`);

/** Does this headline come from the producer? */
export const madeBy = (producer, headline) => new RegExp(`^(?:${source(producer.title)})$`).test(headline);

/**
 * The producers to plan for one repo. skip: names turned off (GEL_BATCH_SKIP), onlyNames: --only-producer (also runs one that
 * is not due), headlines: the commit headlines the open branch holds.
 */
export function pickProducers(producers, { now = new Date(), skip = [], onlyNames, headlines = [] } = {}) {
  return producers.filter((p) => {
    if (skip.includes(p.name)) return false;
    if (onlyNames?.length) return onlyNames.includes(p.name);
    return p.due(now) || headlines.some((h) => madeBy(p, h));
  });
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
    try { out = await producer.plan({ ...ctx, read: overlay(ctx.read, files), state: ctx.states?.get(producer.name) }); }
    catch (e) { failed.push({ name: producer.name, error: String(e.stderr ?? e.message).split("\n")[0] }); continue; }
    if (!out || out.skip) { skipped.push({ name: producer.name, why: out?.skip ?? "nothing to do" }); continue; }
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
export const prBody = (planned) => [
  `GEL's org changes for this repo, one commit each, on one branch so CI runs once for all of them ([flisk-sh/gel docs/batch-branch.md](https://github.com/flisk-sh/gel/blob/main/docs/batch-branch.md)).`,
  allGelOnly(planned)
    ? "Every change here is in GEL's own files, so the merge job merges it once the required checks passed (ADR 0014)."
    : "Some change here is outside GEL's own files, so the merge job waits for every check.",
  ...planned.map((p) => `## ${p.title}\n\n${p.body}`.trim()),
  "Opened by `scripts/batch.mjs` (the Batch org changes workflow in flisk-sh/gel), which runs every 6 hours and rebuilds this branch from the default branch each time. A commit pushed here by hand stops that: the branch is then left alone.",
].join("\n\n");

export const allGelOnly = (planned) => planned.length > 0 && planned.every((p) => p.producer.gelOnly);

/** Does a branch with these commits (as the pulls API lists them) hold a commit with this title? Old jobs ask before they act. */
export const carries = (commits, title) => commits.some((c) => madeBy({ title }, c.commit.message.split("\n")[0]));

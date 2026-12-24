// The status page: every GEL job, whether its changes go in the batch, and what it did in the last days. Pure;
// scripts/status.mjs reads GitHub. A private repository is counted and never named: the page is public.
import { madeBy, BRANCH as BATCH } from "./batch/plan.mjs";
import { onBranch } from "./jobs.mjs";

export const STUCK_HOURS = 24;
// the fixers run each night, so two nights without a pull request means they cannot do the rest
export const STOPPED_HOURS = 48;
const hours = (from, at) => (Date.parse(at) - Date.parse(from)) / 3_600_000;

/**
 * The newest runs of one workflow, newest first: did it work, and since when not. A cancelled or skipped run says neither.
 * isNew: the workflow is younger than the longest schedule, so no run yet is no fault.
 */
export function runState(runs, { overdue = false, isNew = false } = {}) {
  const ended = runs.filter((r) => !["cancelled", "skipped", null, undefined, ""].includes(r.conclusion));
  if (!ended.length) return { state: runs.length ? "nothing to do" : isNew ? "not run yet" : "never ran", last: runs[0]?.at ?? null, lastGood: null, url: runs[0]?.url ?? null };
  const good = ended.findIndex((r) => r.conclusion === "success");
  const base = { last: ended[0].at, lastGood: good === -1 ? null : ended[good].at, url: ended[0].url };
  if (good !== 0) return { ...base, state: "failing", failures: good === -1 ? ended.length : good };
  return { ...base, state: overdue ? "late" : "works" };
}

/**
 * One row per change. prs: [{ repo, private, number, url, head, state, createdAt, mergedAt, headlines }]; findings: guard -> count,
 * or null when unknown; workflows: file -> runState(). The first rule that fits names the state.
 */
export function changeRows({ changes, prs, findings, workflows, at }) {
  const batched = (producer) => prs.filter((p) => p.head === BATCH && p.headlines.some((h) => madeBy(producer, h)));
  // a producer that merged nothing in these days clears no findings either, so what waits for it stays red
  const delivers = (name) => { const c = changes.find((x) => x.name === name && x.producer); return Boolean(c) && batched(c.producer).some((p) => p.state === "MERGED"); };
  return changes.map((c) => {
    const inBatch = c.producer ? batched(c.producer) : [];
    const own = prs.filter((p) => onBranch(c.branch, p.head) && !(c.branch === "gel/alert-*" && p.head.startsWith("gel/fix-")));
    const mine = [...inBatch, ...own];
    const open = mine.filter((p) => p.state === "OPEN");
    const old = open.filter((p) => hours(p.createdAt, at) >= STUCK_HOURS || p.conflict);
    const merged = mine.filter((p) => p.state === "MERGED");
    const lastMerge = merged.map((p) => p.mergedAt).sort((a, b) => a.localeCompare(b)).at(-1) ?? null;
    const left = c.fixer ? (findings?.[c.name] ?? null) : null;
    const state = workflows[c.workflow]?.state === "failing" ? "failing"
      : c.person && open.length ? "waits for you"
      : old.length ? "stuck"
      : left > 0 && merged.length && !open.length && hours(lastMerge, at) >= STOPPED_HOURS ? "stopped"
      : merged.length ? "works"
      : open.length ? "started"
      : left > 0 && c.deliveredBy && delivers(c.deliveredBy) ? "waits for the batch"
      : left > 0 ? "delivers nothing"
      : "nothing to do";
    return {
      name: c.name, route: c.route, person: c.person, state, findings: left,
      batch: inBatch.filter((p) => p.state === "MERGED").length, own: own.filter((p) => p.state === "MERGED").length,
      closed: mine.filter((p) => p.state === "CLOSED").length, open: open.length,
      lastMerge,
      look: (c.person ? open : old).filter((p) => !p.private).map((p) => ({ repo: p.repo, number: p.number, url: p.url })),
      hidden: (c.person ? open : old).filter((p) => p.private).length,
    };
  });
}

/** One row per workflow that has runs of its own. */
export const jobRows = (registry, workflows) => Object.entries(registry).filter(([, w]) => w.kind !== "called").map(([file, w]) => ({ file, ...w, ...workflows[file] }));

const BAD = ["failing", "stuck", "delivers nothing", "late", "never ran"];
const day = (t) => (t ? t.slice(5, 16).replace("T", " ") : "-");
const mark = (s) => ({ works: "✅ works", started: "🟢 started", "waits for the batch": "🟢 waits for the batch", "nothing to do": "⚪ nothing to do", "not run yet": "⚪ not run yet", stopped: "🟠 stopped", "waits for you": "🟡 waits for you" })[s] ?? `🔴 ${s}`;
const order = (a, b) => rank(a) - rank(b) || (a.name ?? a.file).localeCompare(b.name ?? b.file);
const RANK = { "waits for you": 1, stopped: 2, "nothing to do": 4, "not run yet": 4 };
const rank = (r) => (BAD.includes(r.state) ? 0 : RANK[r.state] ?? 3);
const links = (r) => [...r.look.slice(0, 6).map((p) => `[${p.repo}#${p.number}](${p.url.replace("https://github.com/", "https://redirect.github.com/")})`), ...(r.look.length > 6 ? [`${r.look.length - 6} more`] : []), ...(r.hidden ? [`${r.hidden} private`] : [])].join(", ");

export function markdown({ changes, jobs, batch, at, days }) {
  const bad = [...changes, ...jobs].filter((r) => BAD.includes(r.state)).length;
  const you = changes.filter((r) => r.state === "waits for you").length;
  const stopped = changes.filter((r) => r.state === "stopped");
  const n = (v) => (v === null ? "-" : v);
  const batched = changes.filter((r) => r.route === "batch").sort(order);
  const single = changes.filter((r) => r.route === "own").sort(order);
  const job = (kind) => jobs.filter((j) => j.kind === kind).sort(order).map((j) => `| \`${j.file.replace(".yml", "")}\` | ${j.url ? `[${mark(j.state)}](${j.url})` : mark(j.state)}${j.failures > 1 ? ` ${j.failures} times in a row` : ""} | ${day(j.last)} | ${day(j.lastGood)} | ${j.does} |`);
  const jobTable = (title, kind) => [`## ${title}`, "", "| Job | State | Last run | Last success | What it does |", "|---|---|---|---|---|", ...job(kind), ""];
  return [
    "# What GEL is doing", "",
    `Written ${at.slice(0, 16).replace("T", " ")} UTC from GitHub, by \`scripts/status.mjs\`. Pull requests are the open ones, and those opened in the last ${days} days.`, "",
    `**${bad} ${bad === 1 ? "thing needs" : "things need"} a fix, ${you} ${you === 1 ? "waits" : "wait"} for you, ${stopped.length} stopped with ${stopped.reduce((a, r) => a + r.findings, 0)} findings left, ${changes.length + jobs.length - bad - you - stopped.length} fine.** Problems are at the top of each table.`, "",
    "## Goes in the batch", "",
    `One pull request per repository (\`gel/batch\`) carries all of these. ${batch.prs} opened, ${batch.single} of them with one change only.`, "",
    "| Change | State | Merged in a batch | Merged alone | Closed | Open | Last merge | Look at |", "|---|---|---|---|---|---|---|---|",
    ...batched.map((r) => `| \`${r.name}\` | ${mark(r.state)} | ${r.batch} | ${r.own} | ${r.closed} | ${r.open} | ${day(r.lastMerge)} | ${links(r)} |`), "",
    "## Does not go in the batch", "",
    "Each has a pull request of its own, so one that fails holds back nothing else and one revert undoes it.", "",
    "| Change | State | Who merges | Findings left | Merged | Closed | Open | Last merge | Look at |", "|---|---|---|---|---|---|---|---|---|",
    ...single.map((r) => `| \`${r.name}\` | ${mark(r.state)} | ${r.person ? "a person" : "GEL"} | ${n(r.findings)} | ${r.own} | ${r.closed} | ${r.open} | ${day(r.lastMerge)} | ${links(r)} |`), "",
    ...jobTable("Jobs that open pull requests", "change"),
    ...jobTable("Jobs that work on open pull requests", "on-pr"),
    ...jobTable("Jobs that watch and report", "watch"),
    ...jobTable("GEL's own repository", "own"),
    "## The states", "",
    `- **failing**: the job's last finished run failed. **late**: its schedule passed and it did not run. **never ran**: older than 8 days and no run, or the workflow is missing.`,
    `- **stuck**: a pull request is open for ${STUCK_HOURS} hours or more, or has a conflict. **waits for you**: by design a person merges it.`,
    "- **delivers nothing**: the guard has findings, and the fixer opened no pull request.",
    "- **waits for the batch**: the guard has findings, and this fixer has no pull request of its own. The next `pin` change brings the fix to each repository.",
    `- **stopped**: the fixer merged what it could. Findings are left and nothing merged for ${STOPPED_HOURS} hours: the rest needs a person or a better rule.`,
    "- **works**: something merged. **started**: opened, not merged yet. **nothing to do**: no findings and no pull request.", "",
    "What goes in the batch and why: [ADR 0039](https://github.com/flisk-sh/gel/blob/main/docs/adr/0039-what-goes-in-the-batch-and-one-page-that-shows-every-job.md). What each fixer found over 30 days: [fix-report.md](fix-report.md).", "",
  ].join("\n");
}

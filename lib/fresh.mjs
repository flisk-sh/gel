// What a pull request adds to a check that only warns (ADR 0111). The old findings stay warnings; a new one blocks, for the checks a house
// names in "new". Pure: it runs the check a second time, on the same files as they were at the base.
import { MIN_JUDGED } from "./keep-report.mjs";

/** The share of judged findings that must be right before a check may block new ones, as for "block" (lib/metrics.mjs). */
export const RIGHT_SHARE = 0.95;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** The config without the frozen counts: with them, one finding more in a file shows all its old ones, and the base shows none. */
const unfrozen = (cfg) => Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, isObject(v) && "baseline" in v ? { ...v, baseline: {} } : v]));
const kindOf = (f) => `${f.file}\0${String(f.message).replace(/\d+/g, "#")}`;
const lineOf = (text, n) => (n ? text?.split("\n")[n - 1]?.trim() : undefined) || null;

/**
 * The findings the change brought in. New is a line that was not among the old findings of its kind in this file, and only when the file has
 * more of that kind than before: a moved line is not new, and neither is one that was changed and is as wrong as it was.
 */
export function added(now, before, read, readBefore) {
  const old = new Map();
  for (const f of before) {
    const k = kindOf(f);
    if (!old.has(k)) old.set(k, []);
    old.get(k).push(lineOf(readBefore(f.file), f.line));
  }
  const groups = new Map();
  for (const f of now) {
    const k = kindOf(f);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  const out = [];
  for (const [k, list] of groups) {
    const was = [...(old.get(k) ?? [])];
    const more = list.length - was.length;
    if (more <= 0) continue;
    const unknown = list.filter((f) => {
      const i = was.indexOf(lineOf(read(f.file), f.line));
      if (i >= 0) was.splice(i, 1);
      return i < 0;
    });
    out.push(...unknown.slice(-more)); // some of the unknown lines are old ones that were changed: only so many can be new
  }
  return out;
}

/** Runs `guard` on the changed files as they are and as they were, and gives the new findings. Null when there is no base to compare with. */
export async function freshFindings(guard, { files, cfg, changes, readBase, read, ...rest }) {
  if (!changes || !readBase) return null;
  const from = new Map(changes.filter((c) => c.status !== "D").map((c) => [c.file, c.status === "A" ? null : c.from ?? c.file]));
  const mine = files.filter((f) => from.has(f));
  const texts = new Map();
  // an old file answers to its new name, so a rename brings nothing in
  const readBefore = (f) => {
    if (!texts.has(f)) texts.set(f, from.has(f) ? from.get(f) && readBase(from.get(f)) : readBase(f));
    return texts.get(f) ?? null;
  };
  const args = { ...rest, cfg: unfrozen(cfg), changes: null, readBase: null };
  const now = await guard.run({ ...args, files: mine, read });
  const before = await guard.run({ ...args, files: mine.filter((f) => readBefore(f) !== null), read: readBefore });
  return added(now.findings ?? [], before.findings ?? [], read, readBefore);
}

/** How the judged findings of a check came out: { judged, right }. */
export function judgedOf(check, labels) {
  const mine = labels.filter((l) => l.guard === check && ["real", "false"].includes(l.verdict));
  return { judged: mine.length, right: mine.filter((l) => l.verdict === "real").length };
}

/** Why a check may not be in a house's "new": problems as text. `gel selftest` fails on one. `whole`: the checks that look at the whole tree. */
export function newProblems(names, labels, whole, known) {
  return (names ?? []).flatMap((n) => {
    if (!known.includes(n)) return [`"new" names ${n}, and there is no such check`];
    if (whole.has(n)) return [`${n} looks at the whole repository, so what is new in a pull request can't be told: it blocks or it reports`];
    const { judged, right } = judgedOf(n, labels);
    if (judged >= MIN_JUDGED && right / judged >= RIGHT_SHARE) return [];
    return [`${n} may block new findings after ${MIN_JUDGED} judged ones of which ${RIGHT_SHARE * 100}% were right, and ${right} of ${judged} were (ADR 0111)`];
  });
}

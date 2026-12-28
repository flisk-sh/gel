// Which warnings should be judged next (ADR 0111). Pure: `data` is Cilytics' public data.json, `labels` is docs/gel-labels.json.
import { MIN_JUDGED } from "./keep-report.mjs";
import { judgedOf } from "./fresh.mjs";

export const JUDGE = "Warnings to judge: ";
/** Findings in one line for the fixer: enough to decide on, and few enough to read the code of each. */
export const SAMPLE = 10;
/** A sample from fewer repositories says how one project writes, not whether the check is right. */
const MIN_REPOS = 2;

// a small fixed shuffle, so everybody gets the same sample for a check on the same data
function pick(list, n) {
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
  const at = (x) => `${x.repo}/${x.file}:${x.line}`;
  const files = new Set(); // one place of a file: ten lines of one file are one opinion
  return [...list].sort((a, b) => hash(at(a)) - hash(at(b)) || at(a).localeCompare(at(b)))
    .filter((x) => !files.has(`${x.repo}/${x.file}`) && files.add(`${x.repo}/${x.file}`)).slice(0, n);
}

/**
 * The check with the most open warnings that nobody judged enough: { check, open, repos, whole, sample }, or null. `whole`: the checks that look
 * at the whole repository. They come last: those can only block everything, and the others can start with what is new.
 */
export function toJudge(data, labels, known, whole = new Set()) {
  const checks = new Map();
  for (const r of data?.repos ?? []) {
    for (const g of r.gel?.guards ?? []) {
      if (g.pass || g.level !== "report" || !known.includes(g.guard) || !g.findings) continue;
      const c = checks.get(g.guard) ?? { check: g.guard, open: 0, repos: 0, found: [] };
      c.open += g.findings;
      c.repos++;
      c.found.push(...(g.top ?? []).filter((t) => t.file && t.line).map((t) => ({ repo: r.name, file: t.file, line: t.line })));
      checks.set(g.guard, c);
    }
  }
  const open = [...checks.values()].filter((c) => c.repos >= MIN_REPOS && new Set(c.found.map((f) => `${f.repo}/${f.file}`)).size >= MIN_JUDGED && judgedOf(c.check, labels).judged < MIN_JUDGED);
  const top = open.sort((a, b) => whole.has(a.check) - whole.has(b.check) || b.open - a.open || a.check.localeCompare(b.check))[0];
  return top ? { check: top.check, open: top.open, repos: top.repos, whole: whole.has(top.check), sample: pick(top.found, SAMPLE) } : null;
}

/** The line on the fix list. A path comes from a repository, so one with other characters than a path has is left out. */
export function judgeLine(next, org) {
  if (!next) return null;
  const places = next.sample.filter((s) => /^[\w./@+()[\]-]+$/.test(s.file)).map((s) => `${org}/${s.repo} ${s.file}:${s.line}`);
  return `${JUDGE}${next.check}, ${next.open} open in ${next.repos} repositories. Read the code at each of these places and decide whether you would change it because of the warning: ${places.join(", ")}. `
    + `Write each into docs/gel-labels.json as {"guard": "${next.check}", "repo", "file", "line", "verdict": "real" or "false", "why"}. Who wrote the check does not judge it. `
    + "A wrong one also becomes a good case of the check, and the check is made narrower. With 95% right of 5 or more, add the check to "
    + `${next.whole ? '"block"' : '"new"'} in house/flisk/house.json (docs/adr/0111)`;
}

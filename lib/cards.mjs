// The lists of guards in the README and docs/guards.md, written from the cards (ADR 0082, part 6). Nobody types them.
import { FIXER_NAMES } from "./fixers.mjs";
import { families } from "./families.mjs";

const OPEN = "<!-- gel:guards -->", CLOSE = "<!-- /gel:guards -->";
const cell = (t) => t.replaceAll("|", "\\|").replaceAll("\n", " ");
const setName = (s) => (s === "core" ? "Core" : "House: Flisk");

/** `text` with everything between the two markers replaced. */
export function between(text, body) {
  const a = text.indexOf(OPEN), b = text.indexOf(CLOSE);
  if (a < 0 || b < a) throw new Error(`the ${OPEN} markers are missing`);
  return `${text.slice(0, a + OPEN.length)}\n${body}\n${text.slice(b)}`;
}

/** The README: one table for each set, one row for each guard with its checks. A house is folded away: it is not for the reader. */
export function readmeList(cards) {
  const all = families(cards);
  return [...new Set(all.map((f) => f.set))].map((set) => {
    const mine = all.filter((f) => f.set === set);
    const checks = mine.reduce((n, f) => n + f.checks.length, 0);
    const count = `${mine.length} guards with ${checks} checks`;
    const table = ["| Guard | Finds |", "| --- | --- |", ...mine.map((f) => `| ${f.title} | ${f.checks.map((c) => `\`${c.name}\` ${cell(c.what)}`).join("<br>")} |`)];
    if (set === "core") return [`**Core**: ${count}`, "", ...table].join("\n");
    return [`<details><summary>${setName(set)}: ${count}, only for Flisk's own repositories</summary>`, "", ...table, "", "</details>"].join("\n");
  }).join("\n\n");
}

/** docs/guards.md: a heading for each guard, a row with the exact rule for each check. */
export function rulesList(cards, { blocks }) {
  return families(cards).map((f) => [`## ${f.title}`, "", `${f.what} ${setName(f.set)}.`, "", "| Check | Fails when | For | |", "| --- | --- | --- | --- |",
    ...f.checks.map((c) => {
      const notes = [blocks.includes(c.name) ? "blocks by default" : "", FIXER_NAMES.includes(c.name) ? `\`gel fix ${c.name}\`` : "", c.optIn ? "opt-in" : ""].filter(Boolean).join(", ");
      return `| \`${c.name}\` | ${cell(c.rule)} | ${c.kinds.join(", ")} | ${notes} |`;
    })].join("\n")).join("\n\n");
}

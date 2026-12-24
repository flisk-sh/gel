// No node imports here: this file also runs in a browser.
// A pull request that says itself that the real thing was not tried, and changes product code, merged like any other
// (flisk-sh/learn#192: "- [ ] Not tried on a real Fleet computer"; the owner found the bug an hour later). See docs/adr/0049.
// ctx.claim: title and body. ctx.draft: a draft is waiting for somebody, so it passes.
// Two ways out, both visible: do the test and say how, or name where it is followed up ("Untested, tracked in #12").
import { isSourceFile, isLoopBranch } from "../tests-with-change/index.mjs";

export const name = "said-untested";

const VERB = "(?:tested|tried|verified|checked|run|exercised|measured)";
const SAYS = new RegExp(String.raw`\b(?:not|never|un)[\s-]*(?:yet[\s-]+|been[\s-]+|actually[\s-]+|been[\s-]+actually[\s-]+)?${VERB}\b`, "i");
// "Untested" and "not tried" as the point of the line, not in the middle of a sentence about something else
const LEADS = new RegExp(String.raw`^(?:\**(?:still|also)\**\s+)?(?:not|never)\s+(?:yet\s+)?${VERB}\b|^\**untested\b`, "i");
const TRACKED = /\btracked in\s+(?:[\w.-]+\/[\w.-]+)?#\d+|\btracked in\s+\[?https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+/i;

/** The lines of a description in which the author says that something was not tried. Code, quotes and comments are left out. */
export function admissions(text) {
  const plain = String(text ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, "");
  const out = [];
  for (const raw of plain.split(/\r?\n/)) {
    if (/^\s*>/.test(raw)) continue;
    const box = /^\s*[-*+]\s*\[( |x|X)\]\s*(.*)$/.exec(raw);
    const line = (box ? box[2] : raw.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").replace(/^#+\s+/, "")).trim();
    if (box && box[1] !== " ") continue; // a ticked box says it was done
    if (box ? SAYS.test(line) : LEADS.test(line)) out.push(line);
  }
  return out;
}

export function run({ ctx = {}, cfg = {}, changes }) {
  if (!changes || ctx.draft || isLoopBranch(ctx.prHead)) return { pass: true, findings: [] };
  const product = changes.filter((x) => x.status !== "D" && isSourceFile(x.file, cfg.tests_with_change));
  if (!product.length) return { pass: true, findings: [] };
  const findings = admissions(ctx.claim).filter((l) => !TRACKED.test(l)).map((l) => ({
    file: "(pull request)", line: 0,
    message: `the description says "${l.slice(0, 120)}", and product code changes (${product[0].file}). Try it and write how, or open a draft, or name the issue that follows it up on the same line ("tracked in #12")`,
  }));
  return { pass: findings.length === 0, findings };
}

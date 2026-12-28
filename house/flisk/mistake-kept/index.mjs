// No node imports here: this file also runs in a browser. A fix holds one case in one repository, and the kind of mistake is written down nowhere, so
// it comes back in the next file (docs/adr/0105). So the description of a fix names both, on lines of their own:
//   Mistake: list-read-one-page
//   Keeps: rule unread-page
// ctx.claim: title and body. ctx.subjects: the commit subjects. ctx.draft: not finished yet, so it passes.
import { FIX } from "../../../guards/repeat-fix/index.mjs";
import { isLoopBranch, isSourceFile } from "../../../guards/tests-with-change/index.mjs";

export const name = "mistake-kept";

/** What keeps a mistake away, from weak to strong. */
export const STEPS = ["test", "test of its kind", "rule", "fixer", "shared"];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)+$/;

/** The two lines of a description: { mistake, step, what }, each null when it is missing or not in the shape above. */
export function keptBy(text) {
  const line = (key) => {
    for (const raw of String(text ?? "").split(/\r?\n/)) {
      const at = raw.replace(/[*`_]/g, "").trim();
      if (at.toLowerCase().startsWith(`${key}:`)) return at.slice(key.length + 1).trim();
    }
    return "";
  };
  const mistake = line("mistake").toLowerCase(), keeps = line("keeps");
  const low = keeps.toLowerCase(), step = STEPS.findLast((s) => low === s || low.startsWith(`${s} `)) ?? null;
  const what = step ? keeps.slice(step.length).trim() : "";
  const named = step && (step.startsWith("test") || what); // a rule, a fixer or a shared file has a name
  return { mistake: SLUG.test(mistake) ? mistake : null, step: named ? step : null, what: named ? what : null };
}

export function run({ changes, ctx = {}, cfg = {} }) {
  const fine = { pass: true, findings: [] };
  if (!changes || ctx.draft || ctx.claim == null || isLoopBranch(ctx.prHead) || !ctx.subjects?.some((s) => FIX.test(s))) return fine;
  if (!changes.some((x) => x.status !== "D" && isSourceFile(x.file, cfg.tests_with_change))) return fine;
  const { mistake, step } = keptBy(ctx.claim);
  const missing = [
    !mistake && '"Mistake: <the kind, in two to five words with dashes>", such as "Mistake: list-read-one-page"',
    !step && '"Keeps: <what stops it from coming back>": test, test of its kind, rule <GEL check>, fixer <name> or shared <file>',
  ].filter(Boolean);
  if (!missing.length) return fine;
  return { pass: false, findings: [{ file: "(pull request)", line: 0, message: `this fix does not say what keeps its mistake away. Add to the description, each on a line of its own: ${missing.join("; and ")}. Look for the kind in older fixes first: the second time it needs a step further down that list` }] };
}

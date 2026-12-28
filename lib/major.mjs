// A major change waits for the owner (ADR 0112). `gel run` says the size as a note on its check, and the merge job reads it there: the check ran
// on the commit that would be merged, so nothing is worked out twice. Pure.
import { GUARDS, HOLD_LABEL } from "./merge-green.mjs";

/** On a pull request that was held for its size. The owner takes "hold" off to say yes, and this label tells the job that it was asked. */
export const MAJOR_LABEL = "major";
const TITLE = "GEL size";

const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f%]+/g, " ");
/** The note for GitHub Actions, or null without a diff. */
export const sizeNote = (s) => (s ? `::notice title=${TITLE}::${clean([s.size, ...s.why.slice(0, 5)].join("; ")).slice(0, 400)}` : null);

/** The check runs that can carry the note. */
export const sizeRuns = (runs) => runs.filter((r) => GUARDS.test(r.name));
/** Do these annotations call the change major? One from before the note says nothing, and nothing is held for that. */
export const isMajor = (annotations) => annotations.some((a) => a.title === TITLE && /^major\b/.test(a.message ?? ""));

/** May this pull request be asked about? What GEL and Dependabot write has rules of its own, and a yes is asked for once. */
export const asks = (v, { pr, own }) => v.verdict === "merge" && !own && !(pr.labels ?? []).some((l) => l.name === MAJOR_LABEL);
export const HELD = { verdict: "skip", why: `a major change waits for the owner: taking the label "${HOLD_LABEL}" off says yes` };
export const LABELS = [HOLD_LABEL, MAJOR_LABEL];

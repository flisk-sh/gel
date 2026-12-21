// Producer: the two CI cuts of ADR 0015 (what scripts/ci-trim.mjs does on gel/ci-trim). The rewrites are lib/ci-trim.mjs;
// this file only reads. docs/fleet-branch.md, lib/fleet/batch.mjs for the interface.
import { concurrencyReason, ensureConcurrency, ensureGelSkip, expandInlineOn, gelSkipReason, requiredBlocksSkip } from "../ci-trim.mjs";

export const TITLE = "ci(gel): skip GEL-only PRs in the shared CI, cancel superseded PR runs";

/** Pure: the cuts for one repo. texts: [[path, text]] of its workflows, required() its required check names (read once, lazily). */
export function trim(texts, required) {
  const files = [], skip = [], conc = [], notes = [];
  let req;
  let prWorkflows = 0;
  for (const [path, text] of texts) {
    if (text == null) continue;
    let next = expandInlineOn(text) ?? text;
    const expanded = next;
    if (!gelSkipReason(next)) {
      const blocked = requiredBlocksSkip(req ??= required(), next);
      if (blocked) notes.push(`left to a person: ${path}: ${blocked}`);
      else { const out = ensureGelSkip(next); if (out != null) { next = out; skip.push(path); } }
    }
    const why = concurrencyReason(next);
    if (why !== "does not run on pull_request") prWorkflows++;
    if (why == null) { next = ensureConcurrency(next); conc.push(path); }
    else if (why !== "does not run on pull_request" && why !== "has a concurrency group") notes.push(`left to a person: ${path}: ${why}`);
    // a one-line on: is only written as a block when a cut then applies
    if (next !== text && next !== expanded) files.push({ path, content: next });
  }
  return { files, skip, conc, notes, prWorkflows };
}

const bodyFor = (skip, conc) => `Two cuts to the Actions minutes this repo spends ([flisk-sh/gel ADR 0015](https://github.com/flisk-sh/gel/blob/main/docs/adr/0015-ci-minutes-are-spent-in-batches.md)). Each job bills at least one minute.${skip.length ? `\n\n**A PR that only moves GEL's files skips the shared CI.** In ${skip.map((p) => `\`${p}\``).join(", ")}, \`pull_request\` gains \`paths-ignore\` for \`.github/workflows/gel*.yml\`, \`.github/workflows/endowment.yml\` and \`docs/gel.json\`. A pin bump then runs the required \`gel / GEL guards\` check and no tests, CodeQL or dependency review, which cannot find anything in those files. Any other file in the PR runs everything as before.` : ""}${conc.length ? `\n\n**A new push to a PR stops the run for the commit before it.** ${conc.map((p) => `\`${p}\``).join(", ")} gain${conc.length === 1 ? "s" : ""} \`concurrency\` keyed on the workflow, the event and the PR number, with \`cancel-in-progress: true\`. A push to the default branch, a schedule or a manual run gets a group of its own and is never cancelled.` : ""}`;

export default {
  name: "ci-trim",
  title: TITLE,
  gelOnly: false,
  // daily, as Trim CI was: the Fleet run between 06:00 and 12:00 UTC
  due: (now) => now.getUTCHours() >= 6 && now.getUTCHours() < 12,
  plan({ read, workflows, required, fork }) {
    if (fork) return { skip: "a fork" };
    const out = trim(workflows().map((p) => [p, read(p)]), required);
    if (!out.prWorkflows) return { skip: "no pull_request workflow" };
    if (!out.files.length) return { skip: "every workflow already has both cuts", notes: out.notes };
    return { files: out.files, body: bodyFor(out.skip, out.conc), label: "ci-trim", notes: [...(out.skip.length ? [`skip GEL-only PRs in ${out.skip.join(", ")}`] : []), ...(out.conc.length ? [`concurrency in ${out.conc.join(", ")}`] : []), ...out.notes] };
  },
};

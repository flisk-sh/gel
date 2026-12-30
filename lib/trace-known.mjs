// Mistakes we have met in Flisk Traces before, by the words that JavaScript or Cloudflare uses for them (docs/adr/0134). A line of the fix
// list then names the mistake, and docs/trace-groups.md says under that name what the cause was and what repaired it. No model.
// Only the name leaves this job, never the text it was found in. A name is a hint: another cause can use the same words.

/** [name, pattern], the more exact one first. A new entry needs a merged fix, and a row in docs/trace-groups.md (a test compares the two). */
export const KNOWN = [
  ["free-ai-used-up", /\bdaily free allocation\b/i],
  ["cpu-used-up", /\bexceeded CPU time limit\b/i],
  ["broken-address", /\bURI malformed\b/],
  ["model-answer-cut", /\b(?:Workers AI|the model|model's answer)\b.{0,80}(?:\bUnexpected end of JSON input\b|\bUnexpected token\b|\bis not valid JSON\b|\bstopped inside its JSON\b|\bwas empty\b)/i],
  ["value-missing-in-the-page", /^browser: (?:Uncaught )?TypeError\b.*(?:missing value|\bundefined\b|\bnull\b)/i],
];

/** The name of the known mistake that this group looks like, or null. */
export const knownMistake = (group) => (typeof group?.why === "string" ? KNOWN.find(([, words]) => words.test(group.why))?.[0] ?? null : null);

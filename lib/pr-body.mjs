// The lines a repo's PR readiness check reads (flisk-cli scripts/pr-readiness.mjs): without them every GEL PR is "not
// ready" however green it is. `evidence` must be what GEL really measured.
export const readinessLines = (trivial, evidence) =>
  `Trivial: ${trivial}\n\nTests added or why not: no behaviour of the repo's own code is added; its checks run on this PR.\n\n## Evidence\n\n${evidence}`;

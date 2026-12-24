// Repositories that keep planted defects on purpose, so Cilytics can check that GEL still reports them (scripts/e2e-gel.mjs
// there). GEL never fixes them, and never counts them as work that is left: a finding nobody may fix kept `pinned-actions` red
// on the status page for good (flisk-sh/gel#594). Names without the owner.
export const SANDBOXES = new Set(["gel-e2e"]);

// Moves a consumer repo's GEL pin in .github/workflows/gel.yml to one commit, everywhere it appears:
//   uses: flisk-sh/gel/.github/workflows/gel.yml@<sha> # <comment>   (the reusable workflow)
//   uses: flisk-sh/gel@<sha> # <comment>                             (the action)
//   with: { gel_ref: <sha> }
// All get the same SHA, which also repairs a repo where they had drifted apart. A tag or branch pin (@v1) is left alone.

const USES = /(flisk-sh\/gel(?:\/\.github\/workflows\/gel\.yml)?@)[0-9a-f]{40}([ \t]*#[^\n]*)?/g;
const REF = /(gel_ref:[ \t]*["']?)[0-9a-f]{40}/g;

// The SHAs the file pins now, deduplicated.
export function pinsIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/flisk-sh\/gel(?:\/\.github\/workflows\/gel\.yml)?@([0-9a-f]{40})/g)) out.add(m[1]);
  for (const m of text.matchAll(/gel_ref:[ \t]*["']?([0-9a-f]{40})/g)) out.add(m[1]);
  return [...out];
}

// GUARD_NAMES as written in lib/guards.mjs at some commit.
export function guardNamesIn(source) {
  const m = /export const GUARD_NAMES = \[([^\]]*)\]/.exec(source);
  if (!m) throw new Error("GUARD_NAMES not found in lib/guards.mjs");
  return [...m[1].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1]);
}

// A bump must not start blocking on a guard that did not block before. Under "mode": "block" every guard docs/gel.json
// does not list blocks; before acc34be (2026-11-24) an unlisted guard only warned, and a guard newer than the old pin
// did not run at all. `old` is one entry per pin the repo had: { guards: GUARD_NAMES there, unlistedBlocks: true when
// that pin already blocked unlisted guards }. Returns the file with each such guard listed as "report", or null when
// nothing changes. A listed guard keeps its level, so nothing that blocked before is lowered.
export function reportNewGuards(cfgText, targetGuards, old) {
  let cfg;
  try { cfg = JSON.parse(cfgText); } catch { return null; }
  if (cfg?.mode !== "block") return null;
  const listed = cfg.guards ?? {};
  const added = targetGuards.filter((g) => !(g in listed) && old.some((o) => !o.guards.includes(g) || !o.unlistedBlocks));
  if (!added.length) return null;
  cfg.guards = { ...listed, ...Object.fromEntries(added.map((g) => [g, "report"])) };
  return { text: JSON.stringify(cfg, null, 2) + "\n", added };
}

// The file with every pin set to `sha`, or null when it has no pin to move. `version` is the newest release tag the commit
// contains (v1.17.0): the comment becomes `# v1.17.0 (+abc1234)`, since some repos check that every pin carries a `# vN` comment.
export function bumpPin(text, sha, version) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full commit SHA: ${sha}`);
  if (!pinsIn(text).length) return null;
  return text.replace(USES, `$1${sha} # ${version ? `${version} (+${sha.slice(0, 7)})` : `main ${sha.slice(0, 7)}`}`).replace(REF, `$1${sha}`);
}

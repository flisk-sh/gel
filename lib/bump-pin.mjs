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

// The file with every pin set to `sha`, or null when it has no pin to move.
export function bumpPin(text, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full commit SHA: ${sha}`);
  if (!pinsIn(text).length) return null;
  return text.replace(USES, `$1${sha} # main ${sha.slice(0, 7)}`).replace(REF, `$1${sha}`);
}

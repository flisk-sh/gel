// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
// shared-files: one file used by several repos has ONE source, in flisk-sh/gel (templates/shared/<name>), and a copy must never be
// pasted or edited by hand. A copy is the file `// gel:shared <name> <hash>` on its first line, then the source text unchanged.
//   edited by hand: the text under the marker no longer hashes to the marker's hash.
//   stale:          the marker's hash is not the source's current hash (GEL moved on). `gel fix shared-files` brings the copy over.
//   unknown:        the marker names a source GEL does not have.
// The hashes of the sources are in manifest.mjs, which `node scripts/sync-shared-files.mjs --write` writes (and --check verifies in gel's own CI).
import { SHARED } from "./manifest.mjs";
export const name = "shared-files";

const CODE = /\.(?:[cm]?[jt]s|[jt]sx|jsonc)$/;
export const MARKER = /^\/\/ gel:shared (\S+) ([0-9a-f]{8})\r?\n/;
// Small stable hash (FNV-1a, 32 bit).
export const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const skip = (f) => /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//.test(f);

export function run({ files, read }) {
  const findings = [];
  for (const f of files.filter((f) => CODE.test(f) && !skip(f))) {
    const text = read(f);
    const m = text && MARKER.exec(text);
    if (!m) continue;
    const [, source, marked] = m;
    const current = SHARED[source];
    const fix = "Run `gel fix shared-files`; change the source in flisk-sh/gel templates/shared, never the copy";
    if (!current) findings.push({ file: f, line: 1, message: `shared-files: no shared source named ${source}. ${fix}` });
    else if (hash(text.slice(m[0].length)) !== marked) findings.push({ file: f, line: 1, message: `shared-files: this copy of ${source} was edited by hand. ${fix}` });
    else if (marked !== current) findings.push({ file: f, line: 1, message: `shared-files: this copy of ${source} is stale (GEL has a newer one). ${fix}` });
  }
  return { pass: findings.length === 0, findings };
}

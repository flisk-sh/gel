// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null; `readBytes(file)`, when the
// caller has it, the bytes (a woff2 is not text).
// flisk-sans: Flisk Sans, the one typeface of every Flisk site (flisk-sh/flisk-themes docs/adr/0001), is copied into a site by
// `node scripts/sync-flisk-sans.mjs` or the flisk-sans batch producer, never by hand. A folder holding flisk-sans.css is a copy;
// each file in it must hash (sha256) to guards/flisk-sans/manifest.mjs, which GEL keeps in step with flisk-themes main.
//   missing:  a file of the manifest is not in the folder (the stylesheet names six font files and OFL.txt must travel with them).
//   differs:  a file does not hash to the manifest: edited by hand, or behind a newer Flisk Sans. Run the sync script.
// Starts as "report". A test-only override of the manifest: cfg.flisk_sans.manifest.
import { FLISK_SANS } from "./manifest.mjs";
export const name = "flisk-sans";

const SKIP = /(^|\/)(node_modules|dist|build|\.wrangler|\.gel-engine)\//;

const K = Uint32Array.from("428a2f98 71374491 b5c0fbcf e9b5dba5 3956c25b 59f111f1 923f82a4 ab1c5ed5 d807aa98 12835b01 243185be 550c7dc3 72be5d74 80deb1fe 9bdc06a7 c19bf174 e49b69c1 efbe4786 0fc19dc6 240ca1cc 2de92c6f 4a7484aa 5cb0a9dc 76f988da 983e5152 a831c66d b00327c8 bf597fc7 c6e00bf3 d5a79147 06ca6351 14292967 27b70a85 2e1b2138 4d2c6dfc 53380d13 650a7354 766a0abb 81c2c92e 92722c85 a2bfe8a1 a81a664b c24b8b70 c76c51a3 d192e819 d6990624 f40e3585 106aa070 19a4c116 1e376c08 2748774c 34b0bcb5 391c0cb3 4ed8aa4a 5b9cca4f 682e6ff3 748f82ee 78a5636f 84c87814 8cc70208 90befffa a4506ceb bef9a3f7 c67178f2".split(" "), (h) => parseInt(h, 16));
/** sha256 of a Uint8Array as hex, in plain JS so the guard needs no node:crypto. */
export function sha256(bytes) {
  const n = bytes.length, padded = new Uint8Array(((n + 9 + 63) >> 6) << 6);
  padded.set(bytes); padded[n] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((n * 8) / 2 ** 32)); view.setUint32(padded.length - 4, (n * 8) >>> 0);
  const H = Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19), w = new Uint32Array(64);
  const rotr = (x, k) => (x >>> k) | (x << (32 - k));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10))) >>> 0;
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  return [...H].map((v) => v.toString(16).padStart(8, "0")).join("");
}

export function run({ files, read, readBytes, cfg }) {
  const manifest = cfg?.flisk_sans?.manifest ?? FLISK_SANS;
  const have = new Set(files);
  const bytesOf = (f) => readBytes?.(f) ?? (() => { const t = read(f); return t == null ? null : new TextEncoder().encode(t); })();
  const findings = [];
  for (const css of files.filter((f) => /(^|\/)flisk-sans\.css$/.test(f) && !SKIP.test(f))) {
    const dir = css.slice(0, css.length - "flisk-sans.css".length);
    const fix = "Run `node scripts/sync-flisk-sans.mjs <site> --dir <folder>` from flisk-sh/gel; never edit or paste the copy";
    for (const [file, { sha256: want }] of Object.entries(manifest.files)) {
      const path = dir + file;
      if (!have.has(path)) { findings.push({ file: css, line: 1, message: `flisk-sans: ${path} is missing from the copy of Flisk Sans. ${fix}` }); continue; }
      const bytes = bytesOf(path);
      if (bytes && sha256(bytes) !== want) findings.push({ file: path, line: 1, message: `flisk-sans: ${path} is not the file in ${manifest.source} (edited by hand, or behind a newer Flisk Sans). ${fix}` });
    }
  }
  return { pass: findings.length === 0, findings };
}

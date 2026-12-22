// Flisk Sans is one typeface for every Flisk site, kept in the private repo flisk-sh/flisk-themes (its docs/adr/0001). A site
// carries a copy because a page should not depend on another host, and a site's CI cannot read that repo. So GEL keeps a sha256
// manifest of the source files (guards/flisk-sans/manifest.mjs); the sync script and the batch producer copy a file only when it
// hashes to the manifest, and the flisk-sans guard checks a site's copy against the same manifest. Never paste the files by hand.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export const SOURCE = "flisk-sh/flisk-themes";
export const SOURCE_DIR = "fonts/flisk-sans";
export const MANIFEST_PATH = "guards/flisk-sans/manifest.mjs";
// build.py makes the files; a site does not need it
const LEFT_OUT = new Set(["build.py"]);

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Pure: the manifest as the text of guards/flisk-sans/manifest.mjs. files: Map name -> bytes. */
export function manifestText(files) {
  const entries = [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, bytes]) => `    ${JSON.stringify(name)}: { sha256: "${sha256(bytes)}", size: ${bytes.length} },`);
  return `// Written by \`node scripts/sync-flisk-sans.mjs --manifest\` and by the flisk-sans batch producer, from ${SOURCE} (${SOURCE_DIR}, main).
// Do not edit by hand: it is the one list a site's copy is checked against. tests/flisk-sans.test.mjs checks its shape.
export const FLISK_SANS = {
  source: "${SOURCE}",
  dir: "${SOURCE_DIR}",
  files: {
${entries.join("\n")}
  },
};
`;
}

/** Pure: what differs between source files (Map name -> bytes) and a manifest ({ files: { name: { sha256 } } }): [{ name, why }]. */
export function differences(manifest, files) {
  const out = [];
  for (const [name, { sha256: want }] of Object.entries(manifest.files)) {
    if (!files.has(name)) out.push({ name, why: "missing" });
    else if (sha256(files.get(name)) !== want) out.push({ name, why: "differs" });
  }
  for (const name of files.keys()) if (!(name in manifest.files)) out.push({ name, why: "not in the manifest" });
  return out;
}

/** The files of the source folder as the repo holds them on a ref: Map name -> Buffer, and name -> git blob id. api(path) returns parsed JSON. */
export function fetchSource(api, ref = "main") {
  const list = api(`repos/${SOURCE}/contents/${SOURCE_DIR}?ref=${ref}`);
  const files = new Map(), blobs = new Map();
  for (const f of list.filter((f) => f.type === "file" && !LEFT_OUT.has(f.name))) {
    files.set(f.name, Buffer.from(api(`repos/${SOURCE}/git/blobs/${f.sha}`).content.replace(/\s/g, ""), "base64"));
    blobs.set(f.name, f.sha);
  }
  if (!files.size) throw new Error(`${SOURCE} has no ${SOURCE_DIR} on ${ref}`);
  return { files, blobs };
}

/** The same from a checkout of the source repo on disk. */
export function readSource(checkout) {
  const dir = join(checkout, SOURCE_DIR);
  const files = new Map();
  for (const name of readdirSync(dir).filter((n) => !LEFT_OUT.has(n) && statSync(join(dir, n)).isFile())) files.set(name, readFileSync(join(dir, name)));
  if (!files.size) throw new Error(`${dir} has no files`);
  return { files, blobs: new Map() };
}

/** api(path) over the gh CLI the user is logged in with. */
export const ghApi = (path) => JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 1 << 26 })); // NOSONAR S4036: runs the gh on PATH, like any CLI

/** Pure: the folder a site keeps its copy in, from docs/gel.json text: "flisk_sans": { "dir": "assets/fonts/flisk-sans" }. null when it has not asked for one. */
export function copyDir(gelJsonText) {
  let cfg;
  try { cfg = JSON.parse(gelJsonText ?? "null"); } catch { return null; }
  const dir = cfg?.flisk_sans?.dir;
  return typeof dir === "string" && /^[\w.-]+(?:\/[\w.-]+)*$/.test(dir) && !dir.split("/").includes("..") ? dir : null;
}

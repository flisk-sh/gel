#!/usr/bin/env node
// Copy Flisk Sans into a site, or keep GEL's manifest of it in step with the source (flisk-sh/flisk-themes, fonts/flisk-sans).
//   node scripts/sync-flisk-sans.mjs <site> [--dir assets/fonts/flisk-sans]   copy the files into <site>/<dir> (default: docs/gel.json "flisk_sans".dir)
//   node scripts/sync-flisk-sans.mjs --manifest                               rewrite guards/flisk-sans/manifest.mjs from the source's main
//   node scripts/sync-flisk-sans.mjs --check                                  exit 1 when the manifest is behind the source's main
// --from <checkout of flisk-themes> reads the files from disk, not from GitHub (the repo is private: `gh` must be logged in with access).
// --ref <ref> reads another ref than main (a PR head, to try it before it merges). A file is written only when it hashes to the manifest.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FLISK_SANS } from "../guards/flisk-sans/manifest.mjs";
import { MANIFEST_PATH, copyDir, differences, fetchSource, ghApi, manifestText, readSource } from "../lib/flisk-sans.mjs";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; };
const flag = (k) => argv.includes(`--${k}`);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = () => (opt("from") ? readSource(resolve(opt("from"))) : fetchSource(ghApi, opt("ref") ?? "main"));

if (flag("manifest") || flag("check")) {
  const { files } = source();
  const next = manifestText(files);
  const current = readFileSync(join(root, MANIFEST_PATH), "utf8");
  if (flag("check")) {
    const diff = differences(FLISK_SANS, files);
    if (!diff.length) { console.log("the manifest matches the source"); process.exit(0); }
    for (const d of diff) console.log(`${d.name}: ${d.why}`);
    console.log("run: node scripts/sync-flisk-sans.mjs --manifest");
    process.exit(1);
  }
  if (next === current) console.log("the manifest is current");
  else { writeFileSync(join(root, MANIFEST_PATH), next); console.log(`wrote ${MANIFEST_PATH} (${files.size} files)`); }
  process.exit(0);
}

const site = argv.find((a, i) => !a.startsWith("--") && !["--dir", "--from", "--ref"].includes(argv[i - 1]));
if (!site) { console.error("usage: sync-flisk-sans.mjs <site> [--dir <folder>] | --manifest | --check"); process.exit(2); }
const siteRoot = resolve(site);
const cfgPath = join(siteRoot, "docs/gel.json");
const dir = opt("dir") ?? copyDir(existsSync(cfgPath) ? readFileSync(cfgPath, "utf8") : null);
if (!dir) { console.error('no folder: pass --dir <folder>, or set "flisk_sans": { "dir": "<folder>" } in the site\'s docs/gel.json'); process.exit(2); }
const { files } = source();
const diff = differences(FLISK_SANS, files);
if (diff.length) {
  console.error(`the source does not match GEL's manifest, nothing copied:\n${diff.map((d) => `  ${d.name}: ${d.why}`).join("\n")}\nGEL's flisk-sans job updates the manifest from main; to try a ref now, run --manifest first.`);
  process.exit(1);
}
mkdirSync(join(siteRoot, dir), { recursive: true });
let changed = 0;
for (const [name, bytes] of files) {
  const path = join(siteRoot, dir, name);
  if (existsSync(path) && Buffer.compare(readFileSync(path), bytes) === 0) continue;
  writeFileSync(path, bytes); changed++; console.log(`wrote ${dir}/${name}`);
}
console.log(changed ? `${changed} of ${files.size} files written to ${dir}` : `${dir} is current`);

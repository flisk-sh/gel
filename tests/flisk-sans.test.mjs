// Flisk Sans: the manifest, the sync script, the guard's own sha256 and the batch producer (flisk-themes docs/adr/0001).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FLISK_SANS } from "../guards/flisk-sans/manifest.mjs";
import { run, sha256 as pure } from "../guards/flisk-sans/index.mjs";
import { copyDir, differences, manifestText, sha256, SOURCE, SOURCE_DIR, MANIFEST_PATH } from "../lib/flisk-sans.mjs";
import producer from "../lib/batch/flisk-sans.mjs";

const bytes = (s) => Buffer.from(s);
const source = new Map([["flisk-sans.css", bytes("css")], ["flisk-sans-latin.woff2", bytes("woff")], ["OFL.txt", bytes("licence")]]);
const blobs = new Map([...source.keys()].map((n) => [n, `blob-${n}`]));

test("the guard's own sha256 equals node's, on every length around a block", () => {
  for (const n of [0, 1, 3, 55, 56, 63, 64, 65, 119, 120, 1000, 35584]) {
    const b = Buffer.from(Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255));
    assert.equal(pure(b), createHash("sha256").update(b).digest("hex"), `length ${n}`);
  }
});

test("the committed manifest has the source's shape: the stylesheet, the licence, six fonts, no build.py", () => {
  assert.equal(FLISK_SANS.source, SOURCE);
  assert.equal(FLISK_SANS.dir, SOURCE_DIR);
  const names = Object.keys(FLISK_SANS.files);
  assert.ok(names.includes("flisk-sans.css") && names.includes("OFL.txt"));
  assert.equal(names.filter((n) => n.endsWith(".woff2")).length, 6);
  assert.ok(!names.includes("build.py"));
  for (const f of Object.values(FLISK_SANS.files)) assert.match(f.sha256, /^[0-9a-f]{64}$/);
  // the file on disk is what manifestText writes for it, so the sync script's --manifest finds nothing to change
  const read = Object.fromEntries(Object.entries(FLISK_SANS.files).map(([n, f]) => [n, f]));
  assert.ok(readFileSync(new URL("../guards/flisk-sans/manifest.mjs", import.meta.url), "utf8").includes(`"flisk-sans.css": { sha256: "${read["flisk-sans.css"].sha256}"`));
});

test("manifestText round-trips, and differences names what is missing, changed or new", () => {
  const text = manifestText(source);
  assert.match(text, /export const FLISK_SANS/);
  assert.ok(text.indexOf('"OFL.txt"') < text.indexOf('"flisk-sans.css"'), "sorted, so a run never reorders the file");
  const manifest = { files: Object.fromEntries([...source].map(([n, b]) => [n, { sha256: sha256(b) }])) };
  assert.deepEqual(differences(manifest, source), []);
  const changed = new Map(source); changed.set("flisk-sans.css", bytes("other")); changed.delete("OFL.txt"); changed.set("new.woff2", bytes("x"));
  assert.deepEqual(differences(manifest, changed), [{ name: "flisk-sans.css", why: "differs" }, { name: "OFL.txt", why: "missing" }, { name: "new.woff2", why: "not in the manifest" }]);
});

test("copyDir reads the folder a site asked for, and refuses paths that leave the repo", () => {
  assert.equal(copyDir('{"flisk_sans":{"dir":"assets/fonts/flisk-sans"}}'), "assets/fonts/flisk-sans");
  assert.equal(copyDir('{"flisk_sans":{"dir":"../x"}}'), null);
  assert.equal(copyDir('{"flisk_sans":{"dir":"/etc"}}'), null);
  assert.equal(copyDir('{"guards":{}}'), null);
  assert.equal(copyDir("not json"), null);
  assert.equal(copyDir(null), null);
});

test("the guard compares each file's bytes with the manifest, in any folder", () => {
  const manifest = { source: SOURCE, files: Object.fromEntries([...source].map(([n, b]) => [n, { sha256: sha256(b) }])) };
  const dir = mkdtempSync(join(tmpdir(), "fs-guard-"));
  try {
    const put = (p, b) => { mkdirSync(join(dir, p, ".."), { recursive: true }); writeFileSync(join(dir, p), b); };
    const readBytes = (f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f)) : null);
    for (const [n, b] of source) put(`a/${n}`, b);
    const go = () => run({ files: [...source.keys()].filter((n) => existsSync(join(dir, `a/${n}`))).map((n) => `a/${n}`), read: () => null, readBytes, cfg: { flisk_sans: { manifest } } });
    assert.equal(go().pass, true);
    put("a/flisk-sans-latin.woff2", bytes("tampered"));
    assert.match(go().findings[0].message, /not the file in flisk-sh\/flisk-themes/);
    rmSync(join(dir, "a/OFL.txt"));
    assert.ok(go().findings.some((f) => /OFL\.txt is missing/.test(f.message)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("sync-flisk-sans copies a site's files from a checkout, and refuses a source that does not hash to the manifest", () => {
  const checkout = mkdtempSync(join(tmpdir(), "fs-src-")), site = mkdtempSync(join(tmpdir(), "fs-site-"));
  try {
    mkdirSync(join(checkout, SOURCE_DIR), { recursive: true });
    writeFileSync(join(checkout, SOURCE_DIR, "build.py"), "not copied");
    const script = new URL("../scripts/sync-flisk-sans.mjs", import.meta.url).pathname;
    // a source that is not the manifest's: nothing is written
    writeFileSync(join(checkout, SOURCE_DIR, "flisk-sans.css"), "something else");
    const bad = (() => { try { execFileSync("node", [script, site, "--dir", "f/fs", "--from", checkout], { stdio: "pipe" }); return null; } catch (e) { return e; } })();
    assert.equal(bad?.status, 1);
    assert.equal(existsSync(join(site, "f")), false);
    // no folder given and none in docs/gel.json
    const none = (() => { try { execFileSync("node", [script, site, "--from", checkout], { stdio: "pipe" }); return null; } catch (e) { return e; } })();
    assert.equal(none?.status, 2);
  } finally { rmSync(checkout, { recursive: true, force: true }); rmSync(site, { recursive: true, force: true }); }
});

test("the producer: manifest update in gel, copy only where asked, nothing while the manifest is behind", () => {
  const state = { source: () => ({ files: source, blobs }) };
  // gel itself: the manifest file follows the source
  const gel = producer.plan({ repo: "flisk-sh/gel", read: () => "old", state });
  assert.equal(gel.files[0].path, MANIFEST_PATH);
  assert.equal(gel.files[0].content, manifestText(source));
  assert.match(producer.plan({ repo: "flisk-sh/gel", read: () => manifestText(source), state }).skip, /current/);
  // a site that has not asked
  assert.match(producer.plan({ repo: "flisk-sh/x", read: () => null, state }).skip, /no "flisk_sans"/);
  // a site that has asked, while gel's committed manifest is not the source
  const ask = (p) => (p === "docs/gel.json" ? '{"flisk_sans":{"dir":"assets/f"}}' : null);
  assert.match(producer.plan({ repo: "flisk-sh/x", read: ask, tree: () => ({ tree: [] }), state }).skip, /manifest is behind/);
  // the same, when the source is the committed manifest
  const real = new Map(Object.keys(FLISK_SANS.files).map((n) => [n, bytes(n)]));
  const sameState = { source: () => ({ files: real, blobs: new Map([...real.keys()].map((n) => [n, `b-${n}`])) }) };
  assert.match(producer.plan({ repo: "flisk-sh/x", read: ask, tree: () => ({ tree: [] }), state: sameState }).skip, /manifest is behind/, "fake bytes do not hash to the real manifest");
  assert.equal(producer.due(new Date("2026-12-23T07:00:00Z")), true);
  assert.equal(producer.due(new Date("2026-12-23T14:00:00Z")), false);
});

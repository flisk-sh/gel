import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAYS, hitsFor, isDue } from "../guards/security-txt-expiry/index.mjs";
import { fixSecurityTxt, newExpiry } from "../lib/fix-security-txt.mjs";
import { FIXERS, outsideOf } from "../lib/fixers.mjs";

const NOW = Date.parse("2026-12-26T18:00:00Z"), FILE = "public/.well-known/security.txt";
function fix(file, text) {
  const root = mkdtempSync(join(tmpdir(), "gel-sectxt-"));
  try {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), text);
    const res = fixSecurityTxt(root, hitsFor(file, text, NOW), [file], NOW);
    return { ...res, text: readFileSync(join(root, file), "utf8") };
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("the new date is the first of a month, less than a year ahead, and far enough for the guard", () => {
  assert.equal(newExpiry(NOW), "2027-12-01T00:00:00Z");
  for (let day = 0; day < 800; day++) {
    const now = NOW + day * 86_400_000 + 1, ahead = (Date.parse(newExpiry(now)) - now) / 86_400_000;
    assert.ok(ahead < 365 && ahead > 330 && !isDue(newExpiry(now), now), `${new Date(now).toISOString()} gives ${ahead} days`);
  }
});

test("only the date changes, in a file and in code", () => {
  const txt = "Contact: mailto:a@example.com\r\nExpires: 2027-06-01T00:00:00Z\r\nCanonical: https://example.com/\r\n";
  assert.deepEqual(fix(FILE, txt), { files: [FILE], fixed: 1, unresolved: [], text: txt.replace("2027-06-01", "2027-12-01") });
  const js = 'const body = ["Contact: mailto:a@example.com", "Expires: 2026-01-01T00:00:00.000+02:00"].join("\\n");\n';
  assert.equal(fix("src/portal.ts", js).text, js.replace("2026-01-01T00:00:00.000+02:00", "2027-12-01T00:00:00Z"));
});

test("a date is due from 180 days on, and an unreadable one always", () => {
  assert.deepEqual([DAYS - 1, DAYS, DAYS + 1].map((d) => isDue(new Date(NOW + d * 86_400_000).toISOString(), NOW)), [true, false, false]);
  assert.match(hitsFor(FILE, "Expires: 2027-13-41T00:00:00Z\n", NOW)[0].message, /is not a date/);
  assert.equal(hitsFor(FILE, "expires:  2027-01-01T00:00:00Z\n", NOW).length, 1, "field names have no case");
  assert.match(hitsFor(FILE, "\nExpires: 2027-06-01T00:00:00Z\n", NOW)[0].message, /is 156 days away/);
});

test("a signed file is left for a person", () => {
  const signed = "-----BEGIN PGP SIGNED MESSAGE-----\n\nExpires: 2027-06-01T00:00:00Z\n-----BEGIN PGP SIGNATURE-----\n";
  const res = fix(FILE, signed);
  assert.deepEqual([res.files, res.text], [[], signed]);
  assert.deepEqual(res.unresolved, [{ file: FILE, line: 3, why: "the file is signed: a new date needs a new signature" }]);
});

test("a person merges it, and it changes security.txt and code only", () => {
  assert.deepEqual([FIXERS["security-txt-expiry"].autoMerge, FIXERS["security-txt-expiry"].inPr], [false, false]);
  assert.deepEqual(outsideOf("security-txt-expiry", [FILE, "src/index.js", "docs/gel.json", "public/robots.txt"]), ["docs/gel.json", "public/robots.txt"]);
});

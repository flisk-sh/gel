// The autofix's fixer for security-txt-expiry: a new `Expires:` date, the first day of a month and less than a year ahead (RFC 9116
// recommends that). The date is a promise that somebody still reads the contact, so a person merges it (ADR 0072).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expiryDates, isDue } from "../guards/security-txt-expiry/index.mjs";
import { lineAt } from "./js-code.mjs";

/** Pure: the first day of the last month that starts less than a year after `now`. The same all month, so a rebuilt pull request keeps its date. */
export function newExpiry(now) {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth() - (d.getUTCDate() === 1 ? 1 : 0), 1)).toISOString().replace(".000Z", "Z");
}

export function fixSecurityTxt(root, findings, _files, now = Date.now()) {
  const files = [], unresolved = [];
  let fixed = 0;
  for (const file of new Set(findings.map((f) => f.file))) {
    const path = join(root, file), text = readFileSync(path, "utf8"), due = expiryDates(text).filter((e) => isDue(e.date, now));
    if (/-----BEGIN PGP SIGN/.test(text)) { unresolved.push(...due.map((e) => ({ file, line: lineAt(text, e.at), why: "the file is signed: a new date needs a new signature" }))); continue; }
    if (!due.length) continue;
    let out = text;
    for (const { at, date } of due.reverse()) out = `${out.slice(0, at)}${newExpiry(now)}${out.slice(at + date.length)}`;
    writeFileSync(path, out);
    files.push(file);
    fixed += due.length;
  }
  return { files, fixed, unresolved };
}

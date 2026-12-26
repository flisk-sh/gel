// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
// Flags a security.txt whose `Expires:` date is over or less than 180 days away. After that date a researcher must not trust the
// contact in it (RFC 9116, 2.5.5), and no test goes red before the day itself. Reviews of flisk-sh/grow#163 and flisk-sh/learn#75
// asked who would remember. Read in a security.txt file and in code that builds one; a date worked out at run time is fine.
import { isWrittenCode, lineAt } from "../../lib/js-code.mjs";

export const name = "security-txt-expiry";
export const DAYS = 180;
const DAY = 86_400_000;
const TEST = /(?:(?:^|\/)(?:tests?|__tests__|fixtures?)\/)|(?:\.(?:test|spec)\.[cm]?[jt]sx?$)/;
// only security.txt writes this field as an ISO date: the HTTP header of the same name has "Thu, 01 Dec 2027"
const EXPIRES = /\bExpires:[ \t]*(\d{4}-\d\d-\d\d[Tt][\d:.]{5,16}(?:[Zz]|[+-]\d\d:\d\d))/gi;

export const isSecurityTxt = (f) => /(?:^|\/)security\.txt$/.test(f);
const isOurs = (f) => !TEST.test(f) && (isSecurityTxt(f) ? !/(?:^|\/)(?:node_modules|vendor)\//.test(f) : isWrittenCode(f));

/** Pure: every fixed expiry date in a text, as [{ at, date }]. */
export const expiryDates = (text) => [...text.matchAll(EXPIRES)].map((m) => ({ at: m.index + m[0].length - m[1].length, date: m[1] }));

/** Pure: true when a date is over, unreadable, or closer than DAYS. */
export const isDue = (date, now) => !(Date.parse(date) - now >= DAYS * DAY);

export function hitsFor(file, text, now = Date.now()) {
  if (!isOurs(file)) return [];
  return expiryDates(text).filter((e) => isDue(e.date, now)).map(({ at, date }) => {
    const left = Math.floor((Date.parse(date) - now) / DAY);
    const when = Number.isNaN(left) ? "is not a date" : left < 0 ? "is over" : `is ${left} days away`;
    return { file, line: lineAt(text, at), message: `security.txt expires on ${date.slice(0, 10)}, which ${when}: check that the contact still works, then set a new date less than a year ahead` };
  });
}

export function run({ files, read, ctx }) {
  const now = ctx?.now ? Date.parse(ctx.now) : Date.now();
  const findings = files.filter(isOurs).flatMap((f) => hitsFor(f, read(f) ?? "", now));
  return { pass: findings.length === 0, findings };
}

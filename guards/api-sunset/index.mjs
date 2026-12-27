// api-sunset: an operation marked "deprecated" says when it ends. Without a date its callers wait, and then break.
// It counts when the description names a date or says what to use instead by when, an "x-…sunset…" field has it, or an answer has the
// Sunset header (RFC 8594). A house may ask for headers by name ("api": {"sunset": ["Deprecation", "Sunset"]}).
import { deref, lineOf, operations, some, specsOf } from "../../lib/api-file.mjs";

export const name = "api-sunset";
const DATE = /\b20\d\d-\d\d(?:-\d\d)?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (?:\d{1,2}(?:st|nd|rd|th)?,? )?20\d\d\b/i;
const FIELD = /^x-.*(?:sunset|removal|removed|end-of-life|eol|deprecat\w*-(?:date|at|on))/i;

const headersOf = (doc, op) => new Set(Object.values(op.responses ?? {}).flatMap((r) => Object.keys(deref(doc, r).headers ?? {})).map((h) => h.toLowerCase()));
const saysWhen = (doc, op) => headersOf(doc, op).has("sunset") || DATE.test(`${op.description ?? ""} ${op.summary ?? ""}`)
  || Object.entries(op).some(([k, v]) => FIELD.test(k) || (k.startsWith("x-") && v && typeof v === "object" && Object.keys(v).some((x) => /sunset|removal|deprecationdate/i.test(x))));

export function run({ files, read, cfg = {} }) {
  const findings = [];
  const want = Array.isArray(cfg.api?.sunset) ? cfg.api.sunset : [];
  for (const { file, text, doc } of specsOf({ files, read })) {
    const old = operations(doc).filter(({ op }) => op.deprecated === true);
    const add = (list, message) => list.length && findings.push({ file, line: lineOf(text, list[0].path), message: `${list.length} deprecated operations ${message} (${some(list.map((o) => o.where))})` });
    if (want.length) add(old.filter(({ op }) => !want.every((h) => headersOf(doc, op).has(h.toLowerCase()))), `do not send ${want.join(" and ")}`);
    else add(old.filter(({ op }) => !saysWhen(doc, op)), "do not say when they end");
  }
  return { pass: findings.length === 0, findings };
}

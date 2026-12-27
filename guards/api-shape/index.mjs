// api-shape: the names in a new API follow one style, and a list can grow. Only an API this pull request adds is judged.
// A house may say which style ("api": {"names": "camelCase"}), how a time looks ("time": "date-time") and what a list is
// ("list": ["items", "next"]). "any" for one of them leaves it free, for an API that keeps the names of a well-known one.
import { deref, jsonSchema, lineOf, propsOf, some, specsOf } from "../../lib/api-file.mjs";

export const name = "api-shape";
const STYLES = { camelCase: /^[a-z][a-z\d]*(?:[A-Z][a-z\d]*)+$/, snake_case: /^[a-z][a-z\d]*(?:_[a-z\d]+)+$/ };
const styleOf = (n) => Object.keys(STYLES).find((s) => STYLES[s].test(n));
const IS_TIME = /(?:[a-z]At|_at|Time|_time|Timestamp|_timestamp)$/;

/** Calls `see(name, schema)` for each property in a schema, once per place. */
function walk(doc, schema, see, seen = new Set()) {
  const s = deref(doc, schema);
  if (typeof s !== "object" || seen.has(s)) return;
  seen.add(s);
  for (const part of [s.items, s.additionalProperties, ...[s.allOf, s.oneOf, s.anyOf].flatMap((l) => (Array.isArray(l) ? l : []))]) if (part && typeof part === "object") walk(doc, part, see, seen);
  for (const [n, p] of Object.entries(s.properties ?? {})) { see(n, deref(doc, p)); walk(doc, p, see, seen); }
}

const bodiesOf = (doc, { op }) => [op.requestBody, ...Object.values(op.responses ?? {})].filter(Boolean).map((r) => jsonSchema(doc, r)).filter(Boolean);
const isArray = (doc, s) => [deref(doc, s).type].flat().includes("array");

export function run({ files, read, cfg = {}, changes, readBase }) {
  const findings = [];
  const api = cfg.api ?? {};
  for (const { file, text, doc, fresh } of specsOf({ files, read, changes, readBase })) {
    if (!fresh.length) continue;
    const add = (needle, message) => findings.push({ file, line: lineOf(text, needle), message });
    const names = new Map(), numbers = new Set();
    const see = (n, s) => { names.set(n, s); if (IS_TIME.test(n) && [s.type].flat().some((t) => t === "integer" || t === "number")) numbers.add(n); };
    for (const o of fresh) {
      for (const p of o.params) if (["query", "path"].includes(p.in)) see(p.name, deref(doc, p.schema ?? p));
      for (const b of bodiesOf(doc, o)) walk(doc, b, see);
    }
    const by = { camelCase: [], snake_case: [] };
    for (const n of names.keys()) by[styleOf(n)]?.push(n);
    const want = Object.hasOwn(STYLES, api.names ?? "") ? api.names : null;
    const usual = want ?? (by.camelCase.length >= by.snake_case.length ? "camelCase" : "snake_case");
    const other = by[usual === "camelCase" ? "snake_case" : "camelCase"];
    if (other.length && api.names !== "any" && (want || by[usual].length)) add(other[0], `${other.length} names of a new API are not ${usual} (${some(other)})${want ? "" : `, and ${by[usual].length} are: use one style`}`);
    if (api.time === "date-time" && numbers.size) add([...numbers][0], `a new API gives a time as a number (${some([...numbers])}): use text in ISO 8601, in UTC`);
    if (api.list === "any") continue;
    const reads = fresh.filter((o) => o.method === "get").flatMap((o) => Object.entries(o.op.responses ?? {}).filter(([c]) => /^2/.test(c)).map(([, r]) => ({ ...o, schema: jsonSchema(doc, r) }))).filter((o) => o.schema);
    const bare = reads.filter((o) => isArray(doc, o.schema));
    if (bare.length) add(bare[0].path, `a new API answers with a bare list (${some(bare.map((o) => o.where))}): put it in an object, so that a next page or a count can be added later`);
    if (!Array.isArray(api.list)) continue;
    const odd = reads.filter((o) => {
      const props = propsOf(doc, o.schema);
      if (!props || o.path.endsWith("}")) return false;
      const lists = Object.keys(props).filter((k) => isArray(doc, props[k]));
      return lists.length === 1 && Object.keys(props).length <= 3 && !api.list.every((k) => Object.hasOwn(props, k));
    });
    if (odd.length) add(odd[0].path, `a list of a new API does not have ${api.list.join(" and ")} (${some(odd.map((o) => o.where))})`);
  }
  return { pass: findings.length === 0, findings };
}

// api-errors: every error of an API looks the same, says in a word a program can read what went wrong, and a "too many requests" says when to
// come back. One client then handles all of them.
// A house may name the fields of an error ("api": {"error": ["error.code", "error.message"]}), which holds for a new API.
import { deref, findApi, jsonSchema, lineOf, operations, propsOf, some, sources, specsOf } from "../../lib/api-file.mjs";

export const name = "api-errors";
const isError = (code) => /^(?:[45]\d\d|[45]XX|default)$/i.test(code);
const typeOf = (doc, s) => {
  const d = deref(doc, s);
  return String([d.type ?? (d.properties || d.allOf ? "object" : "any")].flat()[0]);
};

/** [{ where, path, code, props, headers }]: each error answer of these operations. props is null when the file does not say. */
function errorsOf(doc, ops) {
  return ops.flatMap((o) => Object.entries(o.op.responses ?? {}).filter(([code]) => isError(code)).map(([code, raw]) => {
    const schema = jsonSchema(doc, raw);
    const props = schema && propsOf(doc, schema);
    return { where: `${o.where} ${code}`, path: o.path, code, props, headers: Object.keys(deref(doc, raw).headers ?? {}) };
  }));
}

// "error:object code:string": what a client reads first
const shapeOf = (doc, props) => Object.entries(props).map(([k, s]) => `${k}:${typeOf(doc, s)}`);

/** Does an error have the field "error.code"? */
function hasField(doc, props, field) {
  let at = props;
  for (const part of field.split(".")) {
    if (!at || !Object.hasOwn(at, part)) return false;
    at = propsOf(doc, at[part]) ?? {};
  }
  return true;
}

export function run({ files, read, cfg = {}, changes, readBase }) {
  const findings = [];
  let described = false;
  for (const { file, text, doc, fresh } of specsOf({ files, read, changes, readBase })) {
    const add = (path, message) => findings.push({ file, line: lineOf(text, path), message });
    const all = errorsOf(doc, operations(doc));
    const known = all.filter((e) => e.props);
    described ||= known.length > 0;
    // The shape most errors share. An answer that has no field in common with it is one a client has to handle on its own.
    const count = new Map();
    for (const e of known) { const k = shapeOf(doc, e.props).sort((a, b) => a.localeCompare(b)).join(" "); count.set(k, (count.get(k) ?? 0) + 1); }
    const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0].split(" ") ?? [];
    const odd = known.filter((e) => !shapeOf(doc, e.props).some((p) => usual.includes(p)));
    if (odd.length) add(odd[0].path, `${odd.length} of ${known.length} error answers look different from the others (${some(odd.map((e) => e.where))}): most have ${usual.map((p) => p.split(":")[0]).join(", ")}`);
    const silent = all.filter((e) => e.code === "429" && !e.headers.some((h) => /^retry-after$/i.test(h)));
    if (silent.length) add(silent[0].path, `${silent.length} answers "429 too many requests" do not name a Retry-After header (${some(silent.map((e) => e.where))}): a program can't tell when to come back`);
    const want = Array.isArray(cfg.api?.error) ? cfg.api.error : [];
    const wrong = errorsOf(doc, fresh).filter((e) => e.props && !want.every((f) => hasField(doc, e.props, f)));
    if (want.length && wrong.length) add(wrong[0].path, `${wrong.length} error answers of a new API do not have ${want.join(" and ")} (${some(wrong.map((e) => e.where))})`);
  }
  // with no description to read, the code has to show it: a word in `code`, or the standard problem document (RFC 9457)
  if (!described) {
    const api = findApi(files, read);
    if (api && !sources(files).some((f) => /\bcode["']?\s*:\s*["'`][\w-]+["'`]|application\/problem\+json/.test(read(f) ?? ""))) {
      findings.push({ file: api, line: 1, message: "the errors of this API carry no code a program can read: it can't tell a bad request from a used-up limit" });
    }
  }
  return { pass: findings.length === 0, findings };
}

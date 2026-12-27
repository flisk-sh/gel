// api-key: no key travels in an address. Addresses end up in logs, in the history of a browser and in the Referer header, a header does not.
// A house may say how a key travels ("api": {"key": "bearer"}), which holds for a new API.
import { deref, lineOf, operations, some, specsOf } from "../../lib/api-file.mjs";

export const name = "api-key";
// names that can only be a secret; "key" and "token" alone also name a row, a page of a list or a link in a mail
const SECRET = /^(?:x[-_])?(?:api[-_]?key|access[-_]?token|auth[-_]?token|bearer[-_]?token|client[-_]?secret|secret[-_]?key|secret|password|passwd)$/i;

export function run({ files, read, cfg = {}, changes, readBase }) {
  const findings = [];
  for (const { file, text, doc, fresh } of specsOf({ files, read, changes, readBase })) {
    const add = (needle, message) => findings.push({ file, line: lineOf(text, needle), message });
    const schemes = Object.entries(doc.components?.securitySchemes ?? doc.securityDefinitions ?? {}).map(([id, s]) => [id, deref(doc, s)]);
    for (const [id, s] of schemes) if (s.type === "apiKey" && s.in === "query") add(id, `the key travels in the address (security scheme "${id}", ?${s.name}=): an address is kept in logs, so take it from the Authorization header`);
    const schemeNames = new Set(schemes.map(([, s]) => s.name));
    const leaks = new Map();
    for (const o of operations(doc)) for (const p of o.params) if (["query", "path"].includes(p.in) && SECRET.test(p.name ?? "") && !schemeNames.has(p.name)) leaks.set(p.name, [...(leaks.get(p.name) ?? []), o.where]);
    for (const [param, where] of leaks) add(where[0].split(" ")[1], `"${param}" travels in the address of ${some(where)}: an address is kept in logs, so take it from a header or the body`);
    if (cfg.api?.key !== "bearer") continue;
    const used = new Set(fresh.flatMap((o) => (o.op.security ?? doc.security ?? []).flatMap((s) => Object.keys(s ?? {}))));
    const other = schemes.filter(([id, s]) => used.has(id) && !(s.type === "apiKey" && s.in === "query") && !["oauth2", "openIdConnect"].includes(s.type) && !(s.type === "http" && /^bearer$/i.test(s.scheme ?? "")));
    for (const [id] of other) add(id, `security scheme "${id}" is not "Authorization: Bearer", which a new API here uses`);
  }
  return { pass: findings.length === 0, findings };
}

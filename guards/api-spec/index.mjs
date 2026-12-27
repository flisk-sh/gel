// api-spec: an API is described by an OpenAPI file a program can use: it is there, it can be read, and each operation has an id, a
// description and its answers. A house may name the version ("api": {"openapi": "3.1"}), which holds for a new file.
// The file may also be made in code: then GEL can't read it here, and `gel api <address>` looks at the live one.
import { deref, findApi, isBuild, lineOf, operations, some, sources, specFiles, specsOf } from "../../lib/api-file.mjs";

export const name = "api-spec";
const LACKS = [
  ["operationId", (op) => op.operationId, "a program needs one to name the call"],
  ["description or summary", (op) => op.description || op.summary, "a reader can't tell what it does"],
  ["responses", (op) => Object.keys(op.responses ?? {}).length > 0, "a reader can't see what comes back"],
];

export function run({ files, read, cfg = {}, changes, readBase }) {
  const findings = [];
  const add = (file, line, message) => findings.push({ file, line, message });
  const named = specFiles(files);
  for (const f of named.filter((x) => /\.json$/i.test(x))) {
    const text = read(f);
    if (text == null) continue;
    try { JSON.parse(text); } catch { add(f, 1, "is not valid JSON: nothing can read this description of the API"); }
  }
  for (const { file, text, doc, fresh } of specsOf({ files, read, changes, readBase })) {
    const ops = operations(doc);
    for (const [what, has, why] of LACKS) {
      const without = ops.filter(({ op }) => !has(deref(doc, op)));
      if (without.length) add(file, lineOf(text, without[0].path), `${without.length} of ${ops.length} operations have no ${what} (${some(without.map((o) => o.where))}): ${why}`);
    }
    const want = cfg.api?.openapi, is = String(doc.openapi ?? doc.swagger);
    if (want && ops.length && fresh.length === ops.length && is !== want && !is.startsWith(`${want}.`)) add(file, 1, `is OpenAPI ${is}; a new API here uses ${want}`);
  }
  // however the project publishes it: a file, a link in llms.txt, or code that makes it
  const linked = files.some((f) => /(^|\/)llms(?:-full)?\.txt$/.test(f) && !isBuild(f) && /openapi|swagger/i.test(read(f) ?? ""))
    || sources(files).some((f) => /openapi|swagger/i.test(read(f) ?? ""));
  if (!named.length && !linked) {
    const api = findApi(files, read);
    if (api) add(api, 1, "routes an API, and no OpenAPI file describes it: a program can't find out what it offers");
  }
  return { pass: findings.length === 0, findings };
}

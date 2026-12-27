// What an API is, from files: the code that routes one and the OpenAPI file that describes one. Used by the api checks, by lib/kinds.mjs
// and by `gel api <url>`. No node imports: this also runs in a browser.
import { parseYaml } from "./yaml-lite.mjs";

export const METHODS = ["get", "put", "post", "delete", "patch", "options", "head", "trace"];
const SRC = /\.(?:m?[jt]s|[jt]sx)$/;
export const isTest = (f) => /(^|\/)(?:tests?|__tests__|e2e)\//.test(f) || /\.(?:test|spec)\./.test(f);
// Bench and example scripts call APIs; they do not route one, and they serve nothing.
const isSupport = (f) => isTest(f) || /(^|\/)(?:node_modules|dist|scripts|bench|examples?)\//.test(f);
// Build output repeats the source; judging it would report every finding once per built page.
export const isBuild = (f) => /(^|\/)(?:_site|dist|build|coverage|vendor|node_modules)\//.test(f);
/** The source files that may route or answer something. */
export const sources = (files) => files.filter((f) => SRC.test(f) && !isSupport(f) && !isBuild(f));

// A source file that routes /v1/... or /api/... is an API a client program calls. /mcp is left to agent-readiness.
// The path alone proves nothing (a CLI holds the health path of a service it starts, a page fetches its own API), so
// the file must also route it: a comparison with the request path, a router call, a route table, or a file under
// app/api or pages/api. A path kept in a constant counts where that constant is routed.
const API_PATH = /["'`]\/(?:v\d+|api)\//;
const re = String.raw; // \x60 below is a backtick
const PATH_LITERAL = re`["'\x60]\/(?:v\d+|api)\/[^"'\x60\n]*["'\x60]`;
const PATH_CONST = new RegExp(re`(export\s+)?\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=\n]+)?=\s*${PATH_LITERAL}`, "g");
const PATH_MEMBER = new RegExp(re`\b(\w+)\s*:\s*${PATH_LITERAL}`, "g");
const HTTP_CLIENT = re`\b(?:axios|client|https?|ky|got|superagent|jQuery|request|fetcher|session)|\$`;
const HTTP_METHOD = re`(?:["'\x60][A-Z]+["'\x60]\s*,\s*)?`;
const ROUTE_FILE = /(^|\/)(?:app|pages)\/api\//;
// `p` is the source of a pattern for the path: a literal, or the name of a constant that holds one.
const routing = (p) => new RegExp([
  // comparisons with the request path
  re`[!=]==?\s*${p}`,
  re`${p}\s*[!=]==?`,
  re`\bcase\s+${p}`,
  re`\.startsWith\(\s*${p}`,
  re`\b(?:path|pathname|url)\.(?:includes|endsWith|match)\(\s*${p}`,
  re`${p}[^\]\n]*\]\s*\.includes\(`,
  // router calls: app.get(path, handler), app.use(path), route("GET", path), @Get(path)
  re`(?<!${HTTP_CLIENT})\.(?:get|post|put|patch|delete|options|head|all|any)\(\s*${p}\s*,`,
  re`\.(?:use|route|on|mount|basePath|register|group)\(\s*${HTTP_METHOD}\[?\s*${p}`,
  re`(?<![.\w])(?:route|addRoute|defineRoute|createRoute|createFileRoute|Route)\(\s*${HTTP_METHOD}${p}`,
  re`@(?:Controller|Get|Post|Put|Patch|Delete|All)\(\s*${p}`,
  // route tables: { "/api/x": handler } (not a proxy target or a plain value), { method, path, handler }
  re`(?:^|[{,])\s*(?:${p}|\[${p}\])\s*:(?!\s*(?:["'\x60\d]|(?:true|false|null)\b|\{\s*target\b))`,
  re`\bpathname\s*:\s*${p}`,
  re`\b(?:path|route|pattern)\s*:\s*${p}[^{}]*\b(?:method|handler|handle)\b`,
  re`\bmethod\s*:[^{}]*\b(?:path|route|pattern)\s*:\s*${p}`,
  re`\burl\s*:\s*${p}[^{}]*\bhandler\b`,
].join("|"), "m");
const ROUTES_LITERAL = routing(PATH_LITERAL);

/** The first source file that routes an API path, or undefined. */
export function findApi(files, read) {
  const src = sources(files);
  const exported = src.flatMap((f) => [...(read(f) ?? "").matchAll(PATH_CONST)].filter((m) => m[1]).map((m) => m[2]));
  return src.find((f) => {
    const text = read(f) ?? "";
    if (API_PATH.test(text) && (ROUTE_FILE.test(f) || ROUTES_LITERAL.test(text))) return true;
    const consts = [...exported.filter((n) => text.includes(n)), ...[...text.matchAll(PATH_CONST)].map((m) => m[2])];
    const names = [...new Set(consts)].map((n) => re`(?<![.\w$])${n.replace(/\W/g, "\\$&")}(?![\w$])`);
    const members = [...new Set([...text.matchAll(PATH_MEMBER)].map((m) => m[1]))].map((n) => re`\b[\w$]+\.${n}\b`);
    return names.length + members.length > 0 && routing(`(?:${[...names, ...members].join("|")})`).test(text);
  });
}

// ---- the OpenAPI file ----
const isSpecName = (f) => /\.(?:json|ya?ml)$/i.test(f) && /(?:^|[-_.])(?:openapi|swagger)/i.test(f.split("/").pop());
const SPEC_HEAD = /^[ \t{]*["']?(?:openapi|swagger)["']?[ \t]*:/m;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The files that are named like an OpenAPI file, without tests, examples and build output. */
export const specFiles = (files) => files.filter((f) => isSpecName(f) && !isTest(f) && !isBuild(f) && !/(^|\/)(?:fixtures?|testdata|examples?)\//.test(f));

/** The document in an OpenAPI or Swagger file, or null when it is something else or cannot be read. */
export function parseSpec(file, text) {
  if (text == null || !SPEC_HEAD.test(text)) return null;
  try {
    const doc = /\.json$/i.test(file) ? JSON.parse(text) : parseYaml(text);
    return isObject(doc) && isObject(doc.paths) ? doc : null;
  } catch { return null; }
}

/** Follows a local $ref (#/components/...); anything else stays as it is. */
export function deref(doc, node) {
  for (let n = 0; typeof node?.$ref === "string" && node.$ref.startsWith("#/") && n < 10; n++) {
    node = node.$ref.slice(2).split("/").reduce((o, k) => o?.[k.replace(/~1/g, "/").replace(/~0/g, "~")], doc);
  }
  return node ?? {};
}

export const lineOf = (text, needle) => {
  const at = (text ?? "").indexOf(needle);
  return at < 0 ? 1 : text.slice(0, at).split("\n").length;
};

/** [{ method, path, where, op, params, item }]: every operation of a document. */
export function operations(doc) {
  const out = [];
  for (const [path, raw] of Object.entries(doc.paths)) {
    const item = deref(doc, raw);
    for (const m of METHODS) {
      const op = item[m];
      if (!isObject(op)) continue;
      const params = [item.parameters, op.parameters].flatMap((l) => (Array.isArray(l) ? l : [])).map((p) => deref(doc, p));
      out.push({ method: m, path, where: `${m.toUpperCase()} ${path}`, op, params });
    }
  }
  return out;
}

/** The schema of a JSON answer, or null. Knows OpenAPI 3 (content) and Swagger 2 (schema). */
export function jsonSchema(doc, response) {
  const r = deref(doc, response);
  const type = Object.keys(isObject(r.content) ? r.content : {}).find((t) => /\bjson\b/i.test(t));
  const schema = type ? r.content[type]?.schema : r.schema;
  return isObject(schema) ? deref(doc, schema) : null;
}

/** The properties of an object schema, with those of allOf: { name: schema }. null when it says nothing about them, or offers a choice. */
export function propsOf(doc, schema, depth = 0) {
  const s = deref(doc, schema);
  if (depth > 5 || s.oneOf || s.anyOf) return null;
  const all = {};
  for (const part of Array.isArray(s.allOf) ? s.allOf : []) Object.assign(all, propsOf(doc, part, depth + 1) ?? {});
  if (isObject(s.properties)) Object.assign(all, s.properties);
  return Object.keys(all).length ? all : null;
}

// Where an API begins: the part of an address up to its version, "/v1" or "/api/v2". "" when it has none.
const versionOf = (path) => {
  const parts = path.split("/");
  const at = parts.findIndex((p) => /^v\d+(?:[a-z]+\d*)?$/i.test(p));
  return at < 0 ? "" : parts.slice(0, at + 1).join("/");
};
// the address of the server can hold the version: https://example.com/v1
const serverPath = (doc) => {
  const url = typeof doc.basePath === "string" ? doc.basePath : doc.servers?.[0]?.url;
  return typeof url === "string" ? url.replace(/^[a-z][a-z\d+.-]*:\/\/[^/]*/i, "").replace(/\/$/, "") : "";
};
export const apiOf = (doc, path) => versionOf(`${serverPath(doc)}${path}`);

/**
 * The operations of an API that this pull request adds: a new file, or a new version in a file that was there. The rules on how an API looks hold
 * for those only, because an address that works must keep working. Returns [] without a base to compare with.
 */
export function newOperations(doc, base) {
  const known = base === null ? new Set() : new Set(Object.keys(base.paths).map((p) => apiOf(base, p)));
  return operations(doc).filter((o) => !known.has(apiOf(doc, o.path)));
}

/** [{ file, text, doc, fresh }]: each OpenAPI file, with the operations of an API that is new here (none on a push, where there is no base). */
export function specsOf({ files, read, changes, readBase }) {
  const out = [], seen = new Set();
  for (const file of specFiles(files)) {
    const twin = file.replace(/\.[^.]+$/, ""); // openapi.json next to openapi.yaml is the same API twice
    const text = read(file);
    const doc = parseSpec(file, text);
    if (!doc || seen.has(twin)) continue;
    seen.add(twin);
    const change = (changes ?? []).find((c) => c.file === file);
    let fresh = [];
    if (change && readBase) {
      const was = change.status === "A" ? null : readBase(change.from ?? file);
      const base = was == null ? null : parseSpec(change.from ?? file, was);
      if (was == null || base) fresh = newOperations(doc, base);
    }
    out.push({ file, text, doc, fresh });
  }
  return out;
}

/** Up to `n` of a list as text, and how many more. */
export const some = (list, n = 3) => `${list.slice(0, n).join(", ")}${list.length > n ? ` and ${list.length - n} more` : ""}`;

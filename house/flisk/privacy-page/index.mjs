// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// privacy-page: a Cloudflare Worker repo (wrangler.toml, .json or .jsonc at the root) with no static site (no index.html in public/, site/,
// static/ or the root: legal-pages judges those) serves its pages from code, so legal-pages never sees it. It needs a privacy page:
// PRIVACY.md at the root, docs/privacy.md, or a `/privacy` route in the code. A PRIVACY.md that GEL generated (it carries a
// `gel:privacy facts=<hash>` marker) is also reported when the facts it was written from have changed (stale). A PRIVACY.md a person wrote is never judged.
// The facts (collectFacts) are the only source of the generated page (lib/fix-privacy-page.mjs): tables and columns from migrations/*.sql,
// cookie names and the lifetime of each (literal or from a constant), third-party hosts the code calls or loads, public wording, sign-in. Whole tree.
// Tune in docs/gel.json: "privacy_page": { "skip": true } for a repo that is not public.
import { render, keepWords, saysTheSame } from "./words.mjs";

export const name = "privacy-page";

const SITE_ROOTS = ["public", "site/public", "site", "static", "."];
const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const isTest = (f) => /(^|\/)(node_modules|tests?|__tests__|fixtures?|dist|build|\.wrangler)\//.test(f) || /\.(?:test|spec)\.[a-z]+$/.test(f);
const code = (files) => files.filter((f) => CODE.test(f) && !isTest(f));
export const isWorker = (files) => files.some((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f));
const hasSite = (files) => SITE_ROOTS.some((r) => files.includes(r === "." ? "index.html" : `${r}/index.html`));

// Small stable hash (FNV-1a, 32 bit): the marker only has to change when the facts do.
export const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const byName = (a, b) => a.localeCompare(b, "en");
const uniq = (a) => [...new Set(a)].sort(byName);
const NOISE_HOSTS = /(^|\.)(w3\.org|schema\.org|sitemaps\.org|example\.(com|org|net)|localhost|modelcontextprotocol\.io|json-schema\.org|cloudflare\.com|ogp\.me)$/i;

// Tables and columns (D1): CREATE TABLE and ALTER TABLE ... ADD COLUMN, from any .sql file and from SQL held in code.
// Hostile text is expected: names live in a Map (a table called `toString` or `__proto__` is a name, not a property), and every scan reads
// at most SQL_LOOK characters after a match, so a huge or unbalanced file costs little.
const FILE_LOOK = 1_000_000, SQL_LOOK = 20_000, MAX_TABLES = 200;
const SQL_FILE = /\.sql$/i;
const IGNORED_COLUMN = /^(PRIMARY|UNIQUE|FOREIGN|CHECK|CONSTRAINT|KEY|INDEX)$/i;
function tablesOf(sources) {
  const t = new Map();
  const put = (table, cols) => { if (t.size < MAX_TABLES || t.has(table)) t.set(table, [...(t.get(table) ?? []), ...cols]); };
  for (const raw of sources) {
    const sql = raw.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
    for (const m of sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"'[]?(\w+)[`"'\]]?\s*\(/gi)) {
      let depth = 1, i = m.index + m[0].length, cur = "";
      const stop = Math.min(sql.length, i + SQL_LOOK), parts = [];
      for (; i < stop && depth > 0; i++) {
        const c = sql[i];
        if (c === "(") depth++; else if (c === ")") { depth--; if (depth === 0) break; }
        if (c === "," && depth === 1) { parts.push(cur); cur = ""; } else cur += c;
      }
      parts.push(cur);
      put(m[1], parts.map((p) => /^\s*[`"'[]?(\w+)/.exec(p)?.[1]).filter((c) => c && !IGNORED_COLUMN.test(c)));
    }
    for (const m of sql.matchAll(/ALTER\s+TABLE\s+[`"']?(\w+)[`"']?\s+ADD\s+(?:COLUMN\s+)?[`"']?(\w+)[`"']?/gi)) put(m[1], [m[2]]);
  }
  return Object.fromEntries([...t.keys()].sort(byName).map((k) => [k, uniq(t.get(k))]));
}

// Bindings in wrangler.toml / .json / .jsonc: D1 databases, KV namespaces, R2 buckets, Durable Objects, queues. Names only, no ids.
function bindingsOf(wrangler) {
  const out = { d1: [], kv: [], r2: [], durableObjects: [], queues: [] };
  const toml = (table) => [...wrangler.matchAll(new RegExp(`\\[\\[${table}\\]\\]([^\\[]{0,2000})`, "g"))].map((m) => /\b(?:binding|name)\s*=\s*"([\w-]+)"/.exec(m[1])?.[1]);
  // the text of the JSON array or object that follows "key", up to its closing bracket (at most 3000 characters)
  const block = (key) => { const at = wrangler.indexOf(`"${key}"`); if (at < 0) return ""; let depth = 0, i = wrangler.indexOf(":", at) + 1; const from = i; for (; i < Math.min(wrangler.length, from + 3000); i++) { const c = wrangler[i]; if (c === "[" || c === "{") depth++; else if (c === "]" || c === "}") { depth--; if (depth <= 0) break; } } return wrangler.slice(from, i); };
  const json = (key) => [...block(key).matchAll(/"(?:binding|name)"\s*:\s*"([\w-]+)"/g)].map((m) => m[1]);
  const pick = (a, b) => uniq([...toml(a), ...json(b)].filter(Boolean));
  out.d1 = pick("d1_databases", "d1_databases");
  out.kv = pick("kv_namespaces", "kv_namespaces");
  out.r2 = pick("r2_buckets", "r2_buckets");
  out.queues = uniq([...wrangler.matchAll(/\[\[queues\.producers\]\]([^\[]{0,500})/g)].map((m) => /\b(?:binding|queue)\s*=\s*"([\w-]+)"/.exec(m[1])?.[1]).filter(Boolean));
  const dos = [...wrangler.matchAll(/\[\[durable_objects\.bindings\]\]([^\[]{0,500})/g)].map((m) => /\bname\s*=\s*"([\w-]+)"/.exec(m[1])?.[1]);
  for (const m of block("durable_objects").matchAll(/"name"\s*:\s*"([\w-]+)"/g)) dos.push(m[1]);
  out.durableObjects = uniq(dos.filter(Boolean));
  return out;
}

// Keys a page keeps in the browser: localStorage / sessionStorage (setItem or property or index), and IndexedDB databases.
function browserStorageOf(texts) {
  const found = { localStorage: new Set(), sessionStorage: new Set(), indexedDB: new Set() };
  for (const text of texts) {
    for (const m of text.matchAll(/\b(localStorage|sessionStorage)\s*\.\s*setItem\(\s*['"`]([\w.:-]{1,80})['"`]/g)) found[m[1]].add(m[2]);
    for (const m of text.matchAll(/\b(localStorage|sessionStorage)\s*\[\s*['"`]([\w.:-]{1,80})['"`]\s*\]\s*=(?!=)/g)) found[m[1]].add(m[2]);
    for (const m of text.matchAll(/\b(localStorage|sessionStorage)\.([A-Za-z_]\w{0,79})\s*=(?!=)/g)) found[m[1]].add(m[2]);
    for (const m of text.matchAll(/\bindexedDB\s*\.\s*open\(\s*['"`]([\w.:-]{1,80})['"`]/g)) found.indexedDB.add(m[1]);
    // a key held in a constant: localStorage.setItem(KEY, ...) with const KEY = 'name'
    for (const m of text.matchAll(/\b(localStorage|sessionStorage)\s*\.\s*setItem\(\s*([A-Z_][A-Z0-9_]{1,40})\s*,/g)) {
      const v = new RegExp(`\\b${m[2]}\\s*=\\s*['"\`]([\\w.:-]{1,80})['"\`]`).exec(text);
      if (v) found[m[1]].add(v[1]);
    }
  }
  return Object.fromEntries(Object.entries(found).map(([k, v]) => [k, uniq([...v])]));
}

// ---- Cookies: which names the code sets, and how long each one is kept. ----
// Cuts `text` from `start` at each top-level `sep` until a top-level character of `end` (or an unmatched closing bracket), stepping over
// strings and templates. Returns { parts, at } (at: where it stopped). It reads LOOK characters at most, so a page or a data table held in one
// string costs little; the part it was cut off in is dropped.
const LOOK = 2000;
function split(text, start, sep, end = "") {
  const parts = [], open = [];
  let cur = "", quote = "", i = start;
  for (; i < text.length; i++) {
    if (i - start > LOOK) return { parts, at: i };
    const c = text[i];
    if (quote) {
      if (c === "\\") { cur += c + (text[++i] ?? ""); continue; }
      if (c === quote) quote = "";
      else if (quote === "`" && c === "$" && text[i + 1] === "{") { open.push("`"); quote = ""; cur += "${"; i++; continue; }
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "(" || c === "[" || c === "{") open.push(c);
    else if (c === ")" || c === "]" || c === "}") {
      if (!open.length) break;
      if (open.pop() === "`") quote = "`";
    } else if (!open.length && end.includes(c)) break;
    else if (!open.length && c === sep) { parts.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  return { parts, at: i };
}
// "days: number = DAYS" -> ["days", "DAYS"]
const declared = (p) => { const m = /^(\w+)\s*(?::[^=]*)?(?:=(?!>)\s*([\s\S]+))?$/.exec(p); return m && [m[1], m[2]?.trim()]; };

// What each file declares: values ({ name: expression }) and functions ({ name, at, params: [[name, default]] }).
function declarations(text) {
  const values = new Map(), fns = [];
  for (const m of text.matchAll(/\b(?:const|let|var)\s+(?=\w)/g)) for (const p of split(text, m.index + m[0].length, ",", ";\n").parts) {
    const d = declared(p.split("//")[0].trim());
    if (d?.[1]) values.set(d[0], d[1]);
  }
  for (const m of text.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(|\bfunction\s+(\w+)\s*\(/g)) {
    const { parts, at } = split(text, m.index + m[0].length, ",");
    if (m[1] && !/^\)\s*(?::[^=;\n]*)?=>/.test(text.slice(at, at + 80))) continue;
    fns.push({ name: m[1] ?? m[2], at: m.index, params: parts.map((x) => declared(x) ?? ["", undefined]) });
  }
  return { text, values, fns };
}

// Resolves an expression at a place in a file to the plain values it can have: a literal, a constant (of this file, or imported), a product
// (7 * 24 * 3600), both sides of `a ? b : c`, or a parameter (its default and what the callers pass). What it cannot read gives no value.
// The code read here is not trusted: functions that call themselves or long products could take forever, so each cookie gets STEPS lookups and
// an expression MOST values, and one repository gets ALL_STEPS. Past that the lifetime is "not found".
const STEPS = 2000, MOST = 16, ALL_STEPS = 200_000;
function resolver(texts) {
  const files = texts.map(([, t]) => declarations(t));
  const imports = (file, id) => [...file.text.matchAll(/\bimport\s*\{([^}]*)\}/g)].some((m) => m[1].split(",").some((x) => x.trim() === id));
  const literal = (e) => { const s = /^(['"`])([\w-]*)\1$/.exec(e); if (s) return s[2]; return /^\d[\d_]*(?:e\d)?$/.test(e) ? Number(e.replace(/_/g, "")) : null; };
  const some = (list) => [...new Set(list)].slice(0, MOST);
  let left = 0, total = ALL_STEPS;
  // Every call of a function: in its own file, and in files that import it and have none of that name.
  const seen = new Map();
  function calls(file, name) {
    if (!seen.has(file)) seen.set(file, new Map());
    const known = seen.get(file);
    if (!known.has(name)) {
      known.set(name, files.filter((f) => f === file || (imports(f, name) && !f.fns.some((x) => x.name === name)))
        .flatMap((f) => [...f.text.matchAll(new RegExp(`(?<![\\w.$]|function\\s)${name}\\(`, "g"))].map((m) => ({ f, at: m.index, args: split(f.text, m.index + m[0].length, ",").parts }))));
    }
    return known.get(name);
  }
  function callers(file, fn, i, depth) {
    const out = new Set();
    for (const c of calls(file, fn.name)) {
      if (left <= 0 || out.size >= MOST) break;
      for (const v of values(c.args[i] ?? fn.params[i][1] ?? "", c.f, c.at, depth)) out.add(v);
    }
    return [...out];
  }
  function identifier(id, file, at, depth) {
    if (file.values.has(id)) { const v = values(file.values.get(id), file, at, depth); if (v.length) return v; }
    const fn = file.fns.filter((f) => f.at < at && f.params.some(([p]) => p === id)).pop();
    if (fn) { const i = fn.params.findIndex(([p]) => p === id); const def = fn.params[i][1]; return some([...(def ? values(def, file, fn.at, depth) : []), ...callers(file, fn, i, depth)]); }
    if (!imports(file, id)) return [];
    const there = files.filter((f) => f !== file && new RegExp(`\\bexport\\s+(?:const|let|var)\\s+${id}\\b`).test(f.text)).map((f) => values(f.values.get(id) ?? "", f, f.text.length, depth));
    return there.length === 1 ? there[0] : []; // two files export this name: do not guess
  }
  function values(expr, file, at, depth = 0) {
    const e = expr.trim();
    if (!e || depth > 6 || left-- <= 0 || total-- <= 0) return [];
    const lit = literal(e);
    if (lit !== null) return [lit];
    if (/^\w+$/.test(e)) return identifier(e, file, at, depth + 1);
    const prop = /^\w+\.(\w+)$/.exec(e); // n.sess, with { sess: '__Host-x_sess' } in the same file
    if (prop) {
      const all = [...file.text.matchAll(new RegExp(`\\b${prop[1]}\\s*:\\s*['"]([\\w-]+)['"]`, "g"))].map((m) => m[1]);
      const host = all.filter((n) => /^__(?:Host|Secure)-/.test(n)); // the bare name next to it is for plain-http localhost
      return host.length ? host : all;
    }
    if (e[0] === "(") { const s = split(e, 1, ","); if (s.at === e.length - 1 && s.parts.length === 1) return values(s.parts[0], file, at, depth + 1); }
    const cond = split(e, 0, "?").parts;
    if (cond.length === 2) return split(cond[1], 0, ":").parts.flatMap((x) => values(x, file, at, depth + 1)).slice(0, MOST);
    const factors = split(e, 0, "*").parts;
    if (factors.length < 2) return [];
    return factors.map((x) => values(x, file, at, depth + 1).filter((v) => typeof v === "number")).reduce((acc, vs) => some(acc.flatMap((a) => vs.map((v) => a * v))), [1]);
  }
  return { files, calls, values, start: () => { left = STEPS; return total > 0; } };
}

const START = /['"`](\$\{\w+(?:\.\w+)?\}|[A-Za-z_][\w-]*)=/g;
const ATTRIBUTE = /;\s*(?:Path=|HttpOnly|Secure\b|SameSite=|Max-Age=|Expires=)/i;
// Cookies as they are written: a string that starts with `name=` and has a cookie attribute behind a `;`, on that line and before the next such string.
function written(text) {
  const starts = [...text.matchAll(START)];
  return starts.map((m, i) => {
    const from = m.index + m[0].length, line = text.indexOf("\n", from);
    return { at: m.index, name: m[1], rest: text.slice(from, Math.min(line < 0 ? text.length : line, starts[i + 1]?.index ?? text.length)) };
  }).filter((c) => ATTRIBUTE.test(c.rest));
}
const CENTURY = 100 * 365 * 86400; // a longer lifetime is a misread, not a fact
const span = (n) => { for (const [size, unit] of [[86400, "day"], [3600, "hour"], [60, "minute"]]) if (n % size === 0) return `${n / size} ${unit}${n === size ? "" : "s"}`; return `${n} second${n === 1 ? "" : "s"}`; };

function cookiesOf(texts) {
  const { files, calls, values, start } = resolver(texts);
  const found = new Map();
  const add = (n) => { if (!found.has(n)) found.set(n, new Set()); return found.get(n); };
  for (const file of files) {
    for (const m of file.text.matchAll(/['"`]((?:__Host-|__Secure-)[\w-]*\w)['"`]/g)) add(m[1]);
    for (const m of file.text.matchAll(/\bcookies?\.set\(\s*['"`]([A-Za-z_][\w-]*)['"`]/gi)) add(m[1]);
    for (const [id, e] of file.values) if (/cookie(?:_?name)?$/i.test(id)) { const v = /^['"`]([A-Za-z]\w*[_-][\w-]*)['"`]$/.exec(e); if (v) add(v[1]); }
    for (const c of written(file.text)) {
      const age = /;\s*Max-Age=(?:(\d+)|\$\{)/i.exec(c.rest);
      // the name and the age can be parameters of one helper: read them call by call, so one cookie does not get another's lifetime
      for (const [n, secs] of pairs(file, c, age)) if (typeof n === "string" && /^[A-Za-z_]/.test(n)) { const s = add(n); if (secs > 0 && secs <= CENTURY) s.add(secs); } // 0 deletes the cookie
    }
  }
  // The shared sign-in (shared/flisk-session) builds its cookie names from a slug, so they stand in no file of the site. The call says them.
  const CALL = "fliskSession(";
  for (const file of files) for (let i = file.text.indexOf(CALL); i >= 0; i = file.text.indexOf(CALL, i + 1)) {
    const line = file.text.slice(file.text.lastIndexOf("\n", i) + 1, i), brace = file.text.indexOf("{", i);
    if (/^\s*(?:\/\/|\*)/.test(line) || /function $/.test(line) || file.text.slice(i + CALL.length, brace).trim()) continue;
    start();
    const at = brace + 1, given = Object.fromEntries(split(file.text, at, ",").parts.map((p) => { const colon = p.indexOf(":"); return [p.slice(0, colon).trim(), p.slice(colon + 1)]; }));
    const [slug] = values(given.slug ?? "", file, at), days = given.days === undefined ? [30] : values(given.days, file, at);
    if (typeof slug !== "string") continue;
    for (const d of days) if (d > 0 && d * 86400 <= CENTURY) add(`__Host-flisk_${slug}`).add(d * 86400);
    add(`__Host-flisk_${slug}`);
    add(`__Host-flisk_${slug}_state`).add(600);
  }
  function pairs(file, cookie, age) {
    start();
    const nameExpr = cookie.name.startsWith("$") ? cookie.name.slice(2, -1) : `"${cookie.name}"`;
    const ageExpr = !age ? "" : age[1] ?? split(cookie.rest, age.index + age[0].length, ",").parts[0] ?? "";
    const fn = file.fns.filter((f) => f.at < cookie.at).pop();
    const i = fn ? fn.params.findIndex(([p]) => p && p === nameExpr) : -1;
    const cross = (names, ages) => names.flatMap((n) => (ages.length ? ages.map((a) => [n, a]) : [[n, 0]]));
    if (i < 0) return cross(values(nameExpr, file, cookie.at), values(ageExpr, file, cookie.at));
    const out = [];
    const j = fn.params.findIndex(([p]) => p && p === ageExpr);
    for (const { f, at, args } of calls(file, fn.name)) {
      if (!start()) break;
      const ages = j < 0 ? values(ageExpr, file, cookie.at) : args[j] ? values(args[j], f, at) : values(fn.params[j][1] ?? "", file, fn.at);
      out.push(...cross(values(args[i] ?? "", f, at), ages));
    }
    return out;
  }
  const cookies = [...found.keys()].sort(byName);
  return { cookies, lifetimes: Object.fromEntries(cookies.filter((n) => found.get(n).size).map((n) => [n, [...found.get(n)].sort((a, b) => a - b).map(span)])) };
}

// What the code does, as plain data. Only things found in the text; nothing is guessed.
export function collectFacts(files, read) {
  const src = code(files);
  const texts = src.map((f) => [f, (read(f) ?? "").slice(0, FILE_LOOK)]);
  const wr = files.filter((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f)).map((f) => read(f) ?? "").join("\n");
  const all = texts.map(([, t]) => t).join("\n") + "\n" + wr;

  // SQL: every .sql file (schema.sql, db/*.sql, migrations/) and SQL written in code. Each file is read up to FILE_LOOK characters.
  const sql = files.filter((f) => SQL_FILE.test(f) && !isTest(f)).sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
  const sqlTexts = [...sql.map((f) => (read(f) ?? "").slice(0, FILE_LOOK)), ...texts.map(([, t]) => t).filter((t) => /CREATE\s+TABLE/i.test(t))];
  const tables = tablesOf(sqlTexts);
  const bindings = bindingsOf(wr);
  const pages = files.filter((f) => /\.html?$/i.test(f) && !isTest(f)).map((f) => (read(f) ?? "").slice(0, FILE_LOOK));
  const browserStorage = browserStorageOf([...texts.map(([, t]) => t), ...pages]);

  const { cookies, lifetimes } = cookiesOf(texts);

  const hosts = [];
  for (const m of all.matchAll(/\bfetch\([^)'"`]*['"`]https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(m[1].toLowerCase());
  for (const m of all.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(m[1].toLowerCase());
  for (const m of all.matchAll(/<(?:link|img|iframe)\b[^>]*\b(?:href|src)\s*=\s*["']https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (/\b(?:rel\s*=\s*["']stylesheet|<img|<iframe)/i.test(m[0])) hosts.push(m[1].toLowerCase());
  // Hosts a Content-Security-Policy lets the page send data to (connect-src), e.g. where an analytics script reports.
  for (const m of all.matchAll(/\bconnect-src\b([^;"`\n]*)/g)) for (const h of m[1].matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) hosts.push(h[1].toLowerCase());
  const thirdParty = uniq(hosts.filter((h) => !NOISE_HOSTS.test(h)));
  // Flisk Sans (flisk-themes ADR 0001): the stylesheet is on flisk.si, the font files come from GitHub, which sees the visitor's address.
  const fliskSans = /\bflisk\.si\/assets\/fonts\/flisk-sans\.css/.test(all);
  const scripts = uniq([...all.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](https?:\/\/[a-z0-9.-]+\.[a-z]{2,}[^"'\s]*)/gi)].map((m) => m[1].replace(/^https?:\/\//, "")));

  const signIn = /login\.flisk\.si/.test(all) ? { host: "login.flisk.si", github: /github/i.test(all) || sql.some((f) => /github/i.test(read(f) ?? "")) } : /github\.com\/login\/oauth/.test(all) ? { host: "github.com", github: true } : null;

  const said = [];
  for (const m of all.matchAll(/(?:^|[\s"'`>*/#])([A-Z][^.\n"'`{};=<>]{0,110}\bpublic\b(?!\/)[^.\n"'`{};=<>]{0,90})\./g)) if (/\b(events?|board|record|log|jobs?|profiles?|pages?)\b/i.test(m[1]) && !/\b(HTTP|GET|POST|class|interface|export)\b/.test(m[1])) said.push(`${m[1].trim()}.`);
  const publicText = uniq(said).slice(0, 4);

  return { tables, bindings, browserStorage, cookies, lifetimes: cookies.length ? lifetimes : [], thirdParty, scripts, signIn, publicText, ...(fliskSans ? { fliskSans } : {}) };
}
export const factsHash = (facts) => hash(JSON.stringify(facts));
export const MARKER = /<!--\s*gel:privacy facts=([0-9a-f]{8})\s*-->/;

// The shared notice (ADR 0023): linking it is having a privacy page.
const SHARED = /https:\/\/flisk\.si\/privacy\b/;

export function run({ files, read, cfg = {} }) {
  const c = cfg.privacy_page ?? cfg["privacy-page"] ?? {};
  if (c.skip || !isWorker(files) || hasSite(files)) return { pass: true, findings: [] };
  const wr = files.find((f) => /^wrangler\.(?:toml|jsonc?)$/.test(f));
  const page = files.find((f) => /^privacy\.md$/i.test(f)) ?? files.find((f) => /^docs\/privacy\.md$/i.test(f));
  if (page) {
    const m = MARKER.exec(read(page) ?? "");
    const facts = m && collectFacts(files, read);
    // new facts that change no word of the page are not stale: there is nothing for the owner to approve (ADR 0088)
    const had = m && read(page);
    if (m && m[1] !== factsHash(facts) && !saysTheSame(had, keepWords(had, render(facts)), { contact: false })) return { pass: false, findings: [{ file: page, line: 1, message: "privacy-page: the generated privacy page is stale: the code's facts (tables, cookies, hosts) changed since it was written. Regenerate it (gel fix privacy-page)" }] };
    return { pass: true, findings: [] };
  }
  if (code(files).some((f) => SHARED.test(read(f) ?? ""))) return { pass: true, findings: [] };
  if (code(files).some((f) => /['"`]\/privacy(?:[-_]policy)?\/?['"`]/.test(read(f) ?? ""))) return { pass: true, findings: [] };
  return { pass: false, findings: [{ file: wr, line: 1, message: "privacy-page: a Worker that serves pages from code has no privacy page (no PRIVACY.md, no docs/privacy.md, no /privacy route). Add PRIVACY.md; gel fix privacy-page writes it from what the code does" }] };
}

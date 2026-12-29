// gel:no-site-chrome code that edits pages, not a page
// Adds the shared Flisk bar and footer to the pages of a site that lack them, and opens a Content-Security-Policy that would
// block them (ADR 0030). Pure: no I/O.
import { isFliskSite } from "../house/flisk/shared-legal-pages/index.mjs";
import { BAR, FOOTER, DOCTYPE, OPT_OUT, forwards, isPageSource, missing } from "../house/flisk/site-chrome/index.mjs";
import { chromeTests } from "./site-chrome-test.mjs";

const SRC = { bar: BAR, footer: FOOTER };

/** The quote to write attributes in, so the tag stays inside the string that holds the page. */
function quoteFor(text, at, page, isHtml) {
  if (isHtml) return '"';
  const delim = text.slice(0, at).trimEnd().at(-1);
  if (delim === '"') return page.includes('=\\"') ? '\\"' : "'";
  return '"';
}

/** Where in one page (from its doctype on) the tags go. */
function insertAt(page) {
  const head = page.search(/<\/head>/i);
  if (head >= 0) return head;
  const after = (re) => { const m = re.exec(page); return m ? m.index + m[0].length : -1; };
  const title = after(/<\/title>/i);
  if (title >= 0) return title;
  const top = page.slice(0, page.search(/<(body|style|h1|main|div)\b/i) + 1 || page.length);
  const metas = [...top.matchAll(/<meta\b[^>]*>/gi)];
  if (metas.length) return metas.at(-1).index + metas.at(-1)[0].length;
  return after(/<!doctype html[^>]*>/i);
}

/** The page cut off where the string that holds it ends: a shared head has no title of its own, and a later page's is not its place. */
function literal(text, at, page, isHtml) {
  const delim = text.slice(0, at).trimEnd().at(-1);
  if (isHtml || !["'", '"', "`"].includes(delim)) return page;
  for (let i = 0; i < page.length; i++) {
    if (page[i] === "\\") i++;
    else if (page[i] === delim) return page.slice(0, i);
  }
  return page;
}

/** `text` with the tags the file lacks in every page it holds. */
export function addChrome(file, text) {
  const lacks = missing(text);
  if (!lacks.length) return text;
  const starts = [...text.matchAll(DOCTYPE)].map((m) => m.index);
  const isHtml = /\.html?$/.test(file);
  let out = text;
  for (let i = starts.length - 1; i >= 0; i--) {
    const page = literal(text, starts[i], text.slice(starts[i], starts[i + 1] ?? text.length), isHtml);
    const at = insertAt(page);
    // a doctype that is only compared or written about, not a page, and a page that only forwards
    if (at < 0 || forwards(page) || !/<(title|meta|body)\b/i.test(page)) continue;
    const q = quoteFor(text, starts[i], page, isHtml);
    const tags = lacks.map((l) => `<script src=${q}${SRC[l]}${q} defer></script>`).join("");
    const pos = starts[i] + at;
    out = out.slice(0, pos) + tags + out.slice(pos);
  }
  return out;
}

const NEEDS = {
  "script-src": ["https://flisk.si", "https://flisk.sh"],
  "style-src": ["https://flisk.si", "'unsafe-inline'"],
  "img-src": ["https://flisk.si"],
  "font-src": ["https://raw.githubusercontent.com"],
  "connect-src": ["https://analytics.flisk.si"],
};
// A policy GEL can read whole: a `Content-Security-Policy:` line of a _headers file, or one string literal on one line that holds
// every directive. A policy put together from parts is left alone (planChrome says so), and so is a sandbox (someone else's page).
const HEADER_LINE = /^(\s*content-security-policy:[ \t]*)(default-src[^\n]*)$/gim;
const LITERAL = /(["'`])(default-src (?:\\.|(?!\1)[^\\\n])*)\1(?=[ \t]*(?:[;)}\]]|,(?![ \t\r\n]*["'`][a-z]+-src)|\r?$))/gm;

function open(policy, esc) {
  if (!policy.includes(";") || /\$\{|\bsandbox\b/.test(policy)) return policy;
  const quote = (t) => (esc && t.startsWith("'") ? `\\'${t.slice(1, -1)}\\'` : t);
  const parts = policy.split(";").map((p) => p.trim()).filter(Boolean).map((p) => p.split(/\s+/));
  const fallback = parts.find((p) => p[0] === "default-src")?.slice(1) ?? [];
  // "nothing loads" with no list of its own for scripts, styles, pictures or fonts is the baseline of answers that are not pages
  if (fallback.join("").replace(/\\/g, "") === "'none'" && !parts.some((p) => /^(script|style|img|font)-src$/.test(p[0]))) return policy;
  let changed = false;
  for (const [directive, wanted] of Object.entries(NEEDS)) {
    const own = parts.find((p) => p[0] === directive);
    const have = own ? own.slice(1) : fallback;
    const bare = have.map((t) => t.replace(/\\/g, ""));
    const add = wanted.filter((w) => {
      if (bare.includes(w)) return false;
      if (w === "'unsafe-inline'") return !bare.some((t) => /^'(nonce|sha)/.test(t));
      return !bare.includes("https:") && !bare.includes("*");
    });
    if (!add.length) continue;
    changed = true;
    const next = [...have.filter((t) => t.replace(/\\/g, "") !== "'none'"), ...add.map(quote)];
    if (own) own.splice(1, own.length, ...next);
    else parts.push([directive, ...next]);
  }
  if (!changed) return policy;
  return parts.map((p) => p.join(" ")).join("; ") + (/;\s*$/.test(policy) ? ";" : "");
}

/** Does this policy let no script run? What script-src says, or default-src where there is none. */
export function noScripts(policy) {
  const of = (name) => new RegExp(`(?:^|;)\\s*${name}\\s+([^;]*)`, "i").exec(policy)?.[1];
  return (of("script-src") ?? of("default-src") ?? "").replace(/\\/g, "").trim() === "'none'";
}
// a policy in code whose script-src names something, also one built from parts
const BUILT_RUNS_SCRIPTS = /default-src [^\n]*?script-src (?!\\?'none)/;
/** Does a policy in `text` let scripts run: through script-src, or through default-src where there is none? */
const runsScripts = (text) => BUILT_RUNS_SCRIPTS.test(text)
  || [...text.matchAll(HEADER_LINE), ...text.matchAll(LITERAL)].some(([, , policy]) => !/\bsandbox\b/.test(policy) && !noScripts(policy));

/**
 * Every policy in `text` that GEL can read whole lets the bar and the footer load. keepClosed: a policy in code that lets no
 * script run stays as it is, because the repo keeps another one for its pages with scripts (flisk-sh/chat#1143).
 */
export const openCsp = (text, { keepClosed = false, onClosed = () => {} } = {}) => text
  .replace(HEADER_LINE, (m, head, policy) => `${head}${open(policy.trimEnd(), false)}`)
  // a picture (an SVG badge) is not a page: its policy stays as it is
  .replace(LITERAL, (m, q, policy, at, all) => {
    if (/image\//.test(all.slice(all.lastIndexOf("\n", at) + 1, at))) return m;
    const next = `${q}${open(policy, q === "'")}${q}`;
    if (next !== m && keepClosed && noScripts(policy)) { onClosed(all.slice(0, at).split("\n").length); return m; }
    return next;
  });

/** A policy in `text` that is built from parts: GEL cannot open it, a person has to. */
export const builtCsp = (text) => /default-src [^\n]*\$\{|["'`]default-src [^"'`\n]*(?:'[\w-]+')?["'`]\s*[,+]/.test(text);

// Pages that stay bare: GEL writes the reason into the file, and the guard reads it there.
export const EXEMPT = {
  chat: Object.fromEntries([
    ...["app-site", "quiz-site", "shop", "shop-route", "sites", "system"].map((n) => [`src/${n}.js`, "draws a visitor's own site"]),
    ...["connect-generic", "connect-thor"].map((n) => [`src/${n}.js`, "a redirect page that submits itself"]),
  ]),
  founder: { "src/preview.js": "draws the founder's own landing page", "src/site.js": "serves the founder's own web page" },
  pages: {
    "services/app/web/src/spaces.ts": "wraps a publisher's page, which has its own Pages bar",
    "services/app/web/static/seal.js": "a publisher's private file",
    // the same file as the served one: a test there holds the two identical
    "bin/seal.js": "a publisher's private file",
    "services/app/web/src/blocked.ts": "a blocked page runs no scripts",
    "services/app/web/src/cv.ts": "a published CV with no scripts",
    "services/app/web/src/legal.ts": "no script and no tracker, on purpose",
    "services/app/publish/src/report.js": "the report form works with no script and no tracker",
  },
  roadmap: { "assets/js/app.js": "a file the visitor downloads" },
  "flisk-inference": Object.fromEntries(["ai-login-runner", "browser-runner", "picker"].map((n) => [`services/app/web/src/${n}.ts`, "runs inside another site's frame"])),
  "flisk-cli": { "cli/src/frontend-frameworks/html-template.ts": "a scaffold for the user's own app" },
  "flisk-demo-animation": { "index.html": "a recorded animation" },
  analytics: { "src/not-found.js": "a deliberately tiny 404 page" },
  gel: { "lib/input-viewport.mjs": "a test harness page", "lib/fix-third-party-hosts.mjs": "code that edits pages, not a page" },
  "flisk-template-launch": { "services/app/web/src/render.ts": "the page promises no scripts" },
};

const marker = (file, reason) => (/\.html?$/.test(file) ? `<!-- ${OPT_OUT} ${reason} -->` : `// ${OPT_OUT} ${reason}`);
/** `text` with the opt-out line: first in a code file, after the doctype in an HTML file. */
export function exempt(file, text, reason) {
  if (text.includes(OPT_OUT)) return text;
  if (/\.html?$/.test(file)) return text.replace(/<!doctype html[^>]*>/i, (d) => `${d}${marker(file, reason)}`);
  const bang = text.startsWith("#!") ? text.indexOf("\n") + 1 : 0;
  return `${text.slice(0, bang)}${marker(file, reason)}\n${text.slice(bang)}`;
}

// only the places a site keeps the policy of its own pages
const CSP_FILE = /(^|\/)(_headers|security-headers\.[jt]s|core\/http\.ts|server\/portal\.ts|src\/(index|app)\.[jt]s)$/;
const CSP_SKIP = /(^|\/)(node_modules|tests?|__tests__|fixtures?|dist|build|vendor|\.wrangler|docs|guards|evals|examples?|templates?|spaces|scripts|bin)\/|(^|\/)embed[^/]*$|\.(?:test|spec|generated|min)\.[a-z]+$/i;

/** One repo: { files: [{ path, content }], notes } or { skip }. */
export function planChrome(read, list = [], repo = "") {
  if (!isFliskSite(list, read)) return { skip: "not a Flisk site, or the site that holds the bar" };
  const changed = new Map(), notes = [], pages = [];
  let added = false;
  for (const path of list) {
    if (!/\.(?:html?|[cm]?[jt]s|[jt]sx)$/.test(path)) continue;
    const text = read(path);
    const reason = EXEMPT[repo]?.[path];
    if (text == null || text.includes(OPT_OUT) || (!reason && (!isPageSource(path, text) || !missing(text).length))) continue;
    if (reason) { changed.set(path, exempt(path, text, reason)); pages.push({ path, bare: true, text }); notes.push(`${path}: stays without them, ${reason}`); continue; }
    const next = addChrome(path, text);
    if (next === text) continue;
    changed.set(path, next);
    pages.push({ path, bare: false, text: next });
    added = true;
    notes.push(`${path}: the shared ${missing(text).join(" and ")}`);
  }
  if (!changed.size) return { skip: "every page has the bar" };
  const policies = list.filter((path) => added && (CSP_FILE.test(path) || (changed.has(path) && !EXEMPT[repo]?.[path])) && !CSP_SKIP.test(path));
  const textOf = (path) => changed.get(path) ?? read(path);
  const keepClosed = policies.some((path) => runsScripts(textOf(path) ?? ""));
  for (const path of policies) {
    const text = textOf(path);
    // a file that opted out keeps its own policy (fliskos#264: a local app whose page holds a control token)
    if (text == null || text.includes(OPT_OUT)) continue;
    if (builtCsp(text)) notes.push(`${path}: a Content-Security-Policy here is built from parts, check that it lets flisk.si load`);
    const next = openCsp(text, { keepClosed, onClosed: (line) => notes.push(`${path}:${line}: this Content-Security-Policy lets no script run and stays closed`) });
    if (next === text) continue;
    changed.set(path, next);
    notes.push(`${path}: the Content-Security-Policy lets them load`);
  }
  // the pages in code bring their test (ADR 0037); an .html file is not product code to tests-with-change, but rides along
  const tests = pages.some((p) => !/\.html?$/.test(p.path)) ? chromeTests(pages, list, textOf) : { files: [], none: [] };
  for (const t of tests.files) { changed.set(t.path, t.content); notes.push(`${t.path}: the test for these pages`); }
  if (tests.none.length) notes.push(`${tests.none.join(", ")}: no test, because GEL found no bun, node or vitest test here to put one beside`);
  return { files: [...changed].map(([path, content]) => ({ path, content })), notes };
}

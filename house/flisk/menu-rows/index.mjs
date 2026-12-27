// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// menu-rows (ADR 0097, 0099): the rows of the side menu every portal shares. The menu itself is kit/ of flisk-sh/portal-template; what a site
// puts in it is data in its source, and this reads that data. A name that is put together while the site runs is not guessed at: `readRows`
// counts it, and the note says how many. What only a browser can see is the Menu watch's.
// A signed-in cabinet that is not made from the template gets the menu from one script (flisk.si/assets/side.js): it says
// `window.fliskMenu = { rows, folded }`. Its rows are read the same way, and an older cabinet that does not ask for the menu is reported.
// A public page never is: it needs no menu. A file that is different on purpose says `gel:menu-ok <reason>`.
export const name = "menu-rows";

export const OPT_OUT = "gel:menu-ok";
export const LEARN = { url: "https://learn.flisk.si/", label: "Learn" };
export const LEGAL = [{ label: "Privacy", href: "https://flisk.si/privacy/" }, { label: "Terms", href: "https://flisk.si/terms/" }];
const MAX_ROWS = 8, MAX_NAME = 24;

const STAMP = /^(.*\/)?kit\/KIT$/;
const SKIP = /(?:(?:^|\/)(?:node_modules|dist|build|\.wrangler|\.gel-engine|kit|tests?|__tests__|examples?|fixtures)\/)|(?:\.(?:test|spec|d)\.[a-z]+$)/;
const SOURCE = /\.[jt]sx?$/;
const MENU = /\bdefineThings\s*\(\s*\{|\bfunction useLive\b|\bconst useLive\b|\/kit\/(?:Menu|Finder)\.tsx/;
const lineAt = (text, i) => text.slice(0, i).split("\n").length;

const REGEX = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//;
/** Does a slash after this code start a regular expression, and not a division? */
const opensRegex = (before) => { const code = before.trimEnd(); return code === "" || "=(,:[!&|?{};+".includes(code.at(-1)) || /\b(?:return|typeof|case)$/.test(code); };

/** What starts at `i` and is not code: { from, to, next }, the part to blank and where the code goes on. null when it is code. */
function notCode(text, i) {
  const c = text[i];
  if (text.startsWith("//", i)) { const end = text.indexOf("\n", i), to = end < 0 ? text.length : end; return { from: i, to, next: to }; }
  if (text.startsWith("/*", i)) { const end = text.indexOf("*/", i + 2), to = end < 0 ? text.length : end + 2; return { from: i, to, next: to }; }
  if (c === "/" && opensRegex(text.slice(Math.max(0, i - 12), i))) {
    const size = REGEX.exec(text.slice(i, i + 2000))?.[0].length;
    return size ? { from: i + 1, to: i + size - 1, next: i + size } : null;
  }
  if (c !== "'" && c !== '"' && c !== "`") return null;
  // an apostrophe in the words of a page is not a string: a quote that does not close on its line opens nothing
  for (let j = i + 1; j < text.length; j += text[j] === "\\" ? 2 : 1) {
    if (text[j] === c) return { from: i + 1, to: j, next: j + 1 };
    if (c !== "`" && text[j] === "\n") return null;
  }
  return null;
}

/** The source with the inside of every string, regular expression and comment blanked, at the same length, so a bracket in a sentence is not a bracket. */
export function mask(text) {
  let out = "", i = 0;
  while (i < text.length) {
    const skip = notCode(text, i);
    out += skip ? text.slice(i, skip.from) + text.slice(skip.from, skip.to).replace(/[^\n]/g, " ") + text.slice(skip.to, skip.next) : text[i];
    i = skip ? skip.next : i + 1;
  }
  return out;
}

const OPEN = "{[(", CLOSE = "}])";
/** Where the bracket at `at` closes, or -1. */
function closing(code, at) {
  for (let i = at, depth = 0; i < code.length; i++) {
    if (OPEN.includes(code[i])) depth++;
    else if (CLOSE.includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}
/** The bracket around `at`, or -1. */
function around(code, at) {
  for (let i = at - 1, depth = 0; i >= 0; i--) {
    if (CLOSE.includes(code[i])) depth++;
    else if (OPEN.includes(code[i]) && depth-- === 0) return i;
  }
  return -1;
}

/** The fields an object literal says itself: { key: { at, end, text, value } }, value only when it is one string. */
export function fields(text, code, open) {
  const close = closing(code, open), out = {};
  if (close < 0) return out;
  const add = (from, to) => {
    const m = /^\s*([A-Za-z_$][\w$]*)\s*:\s*/.exec(code.slice(from, to));
    if (!m) { const short = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(code.slice(from, to)); if (short) out[short[1]] = { key: from, at: from, end: to, text: short[1] }; return; }
    const at = from + m[0].length, end = at + code.slice(at, to).trimEnd().length;
    const said = text.slice(at, end);
    const string = /^(['"])((?:(?!\1)[^\\\n])*)\1$/.exec(said);
    out[m[1]] = { key: from + m[0].search(/\S/), at, end, text: said, ...(string ? { value: string[2] } : {}) };
  };
  let from = open + 1;
  for (let i = open + 1, depth = 0; i <= close; i++) {
    if (OPEN.includes(code[i])) depth++;
    else if (i < close && CLOSE.includes(code[i])) depth--;
    if (i === close || (depth === 0 && code[i] === ",")) { add(from, i); from = i + 1; }
  }
  return out;
}

/** The string a constant of the same file holds, or undefined. */
const constant = (text, id) => (/^[A-Za-z_$][\w$]*$/.test(id) ? new RegExp(`\\bconst ${id.replaceAll("$", "\\$")} = (['"])([^'"\n]*)\\1`).exec(text)?.[2] : undefined);

/** { base: "/p", parts: ["", "deploy"] } of a defineThings, as the addresses the kit makes from it. */
function thingScreens(text, code) {
  const out = [];
  for (const m of code.matchAll(/\bdefineThings\s*\(\s*\{/g)) {
    const f = fields(text, code, m.index + m[0].length - 1);
    const base = f.base?.value;
    if (!base || !f.screens) continue;
    for (const part of f.screens.text.matchAll(/\bpart:\s*(['"])(.*?)\1/g)) out.push({ at: f.screens.at + part.index, addresses: [`${base}/x${part[2] ? `/${part[2]}` : ""}`, ...(part[2] ? [`/${part[2]}`] : [])] });
  }
  return out;
}

/**
 * What one file says about a menu: { rows, links, portal, things }.
 * rows: { at, open, close, group, isTop, label?, to?, picture?, icon? }, each field as `fields` gives it; group is where the list around it opens.
 * links: the rows of the account menu that lead out. portal: the fields of definePortal, or null.
 */
export function readRows(text) {
  const code = mask(text), rows = [], links = [], lists = [];
  const def = /\bdefinePortal\s*\(\s*\{/.exec(code);
  const portal = def ? fields(text, code, def.index + def[0].length - 1) : null;
  const asked = /\bfliskMenu\s*=\s*\{/.exec(code);
  const script = asked ? fields(text, code, asked.index + asked[0].length - 1).rows : null;
  for (const m of code.matchAll(/\{/g)) {
    const close = closing(code, m.index);
    if (close < 0 || !/\blabel\b/.test(code.slice(m.index, close))) continue;
    const f = fields(text, code, m.index);
    if (!f.label) continue;
    const row = { at: m.index, close, group: around(code, m.index), ...f };
    if (script && m.index > script.at && m.index < script.end) { rows.push({ ...row, isTop: true, isScript: true }); continue; }
    if (f.href) { links.push({ ...row, href: { ...f.href, value: f.href.value ?? constant(text, f.href.text) } }); continue; }
    // search results (also made by a function: found("Plans")({ ... })), the choice of a thing, rows that do something and the button to
    // make something are not rows of the menu
    if (f.group || f.id || f.onClick || f.placeholder || !(f.to || f.part || f.items) || /\bcreate\s*:\s*$|\)\s*\(\s*$/.test(code.slice(0, m.index))) continue;
    if (!f.icon && !f.picture && f.label.value === undefined) continue;
    const outer = row.group < 0 ? -1 : around(code, row.group);
    rows.push({ ...row, isTop: !(outer >= 0 && fields(text, code, outer).label) });
  }
  for (const m of code.matchAll(/\blinks\s*:\s*\[/g)) lists.push({ at: m.index, open: m.index + m[0].length - 1, close: closing(code, m.index + m[0].length - 1) });
  return { code, rows, links, lists, portal, things: thingScreens(text, code) };
}

/** The folders of a repository that hold a site with the shared menu, "" for the root. */
export const menuRoots = (files) => files.map((f) => STAMP.exec(f)).filter((m) => m && !/(^|\/)(node_modules|dist|build|\.gel-engine)\//.test(m[0])).map((m) => m[1] ?? "");

/** The files of one site that say what is in its menu: [{ file, text }], the ones that opt out left aside. */
export function menuFiles(files, read, root) {
  const out = [], inner = menuRoots(files).filter((r) => r !== root && r.startsWith(root)); // a site in a folder of this one is judged by itself
  for (const file of files) {
    if (!file.startsWith(root) || inner.some((r) => file.startsWith(r)) || !SOURCE.test(file) || SKIP.test(file.slice(root.length))) continue;
    const text = read(file);
    if (text == null || text.includes(OPT_OUT) || !(file === `${root}portal.config.tsx` || MENU.test(text))) continue;
    out.push({ file, text });
  }
  return out;
}

const fits = (pattern, address) => {
  const want = pattern.split("/").filter(Boolean), have = address.split(/[?#]/)[0].split("/").filter(Boolean);
  return want.length === have.length && want.every((p, i) => p.startsWith(":") || p === have[i]);
};

/** The picture the word list has for a name, or undefined. */
export const pictureFor = (label, words = {}) => (label !== undefined && Object.hasOwn(words, label) ? words[label] : undefined);

/** Everything wrong with the menu of one site: [{ kind, file, at, line, message, ... }]. words: { name: picture }, pictures: what flisk.si has. */
export function menuFaults(site, { words = {}, pictures = [] } = {}) {
  const read = site.map(({ file, text }) => ({ file, text, ...readRows(text) }));
  const faults = [], add = (kind, f, at, message, more = {}) => faults.push({ kind, file: f.file, at, line: lineAt(f.text, at), message, ...more });
  const screens = read.flatMap(({ text, portal }) => (portal?.screens ? [...portal.screens.text.matchAll(/\bpath:\s*(['"])(.*?)\1/g)].map((m) => m[2]) : []));
  for (const f of read) {
    const { portal, rows } = f;
    if (portal && !portal.picture) add("site-picture", f, portal.name?.key ?? 0, "the site has no color picture next to its name: add `picture`, a file name in https://flisk.si/assets/icons", { portal });
    const known = (at, picture) => { if (pictures.length && picture && !pictures.includes(picture)) add("unknown-picture", f, at, `https://flisk.si/assets/icons has no picture "${picture}"`); };
    if (portal?.picture) known(portal.picture.at, portal.picture.value);
    for (const row of rows) {
      known(row.at, row.picture?.value);
      const label = row.label.value, said = label ? `"${label}"` : "a row", word = pictureFor(label, words);
      if ((row.icon || row.isScript) && !row.picture && row.isTop) add("row-picture", f, row.at, `${said} has no color picture: add \`picture: '${word ?? "<name>"}'\``, { row, word });
      if (row.picture?.value && word && row.picture.value !== word) add("word-picture", f, row.at, `${said} has the picture "${row.picture.value}" here and "${word}" on the other sites`, { row, word });
      if (label && label.length > MAX_NAME) add("long-name", f, row.at, `${said} is ${label.length} characters long: over ${MAX_NAME} it is cut off in a narrow menu`);
      const to = row.to?.value;
      if (to?.startsWith("/") && screens.length && !screens.some((s) => fits(s, to))) add("no-screen", f, row.at, `${said} leads to ${to}, and no screen has that address`);
    }
    if (screens.length) for (const t of f.things) for (const a of t.addresses) if (!screens.some((s) => fits(s, a))) add("no-screen", f, t.at, `the menu leads to ${a.replace("/x", "/:id")}, and no screen has that address`);
    const groups = new Map();
    for (const row of rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
    for (const [, own] of groups) if (own.length > MAX_ROWS) add("many-rows", f, own[0].at, `${own.length} rows in one group: over ${MAX_ROWS} nobody reads them all. Leave some out or make a second group`);
    for (const link of f.links) if (link.href.value === LEARN.url && link.label.value !== undefined && link.label.value !== LEARN.label) add("learn-name", f, link.at, `the link to ${LEARN.url} is "${link.label.value}" here and "${LEARN.label}" on the other sites`, { link });
  }
  const listed = read.filter((f) => f.lists.length);
  // a list with a part from elsewhere, or a link that is not written out, may hold them
  const isWhole = listed.every((f) => f.links.every((l) => l.href.value !== undefined) && f.lists.every((l) => !f.code.slice(l.open, l.close).includes("...")));
  if (listed.length && isWhole) {
    const lacks = LEGAL.filter((l) => !listed.some((f) => f.links.some((x) => x.href.value === l.href)));
    const f = listed[0];
    if (lacks.length) add("legal-links", f, f.lists[0].at, `the account menu has no link to ${lacks.map((l) => `${l.label} (${l.href})`).join(" and ")}`, { lacks, list: f.lists[0], links: f.links });
  }
  return faults;
}

// a cabinet that its own code calls one: Chat keeps its app in an <aside> too, and that is not a cabinet
const IS_CABINET = /\bcabinetPage\b/;
const OLD_CABINET = /<aside\b(?:(?!<\/aside>)[^])*?\/auth\/signout/;
/** The cabinets outside the template: [{ file, text, at }] of the ones that ask for the script menu, and of the first one that does not. */
export function scriptMenus(files, read) {
  const asks = [], old = [], roots = menuRoots(files);
  for (const file of files) {
    if (!/\.(?:html|[cm]?[jt]sx?)$/.test(file) || SKIP.test(file) || roots.some((r) => file.startsWith(r))) continue;
    const text = read(file);
    if (text == null || text.includes(OPT_OUT)) continue;
    const at = OLD_CABINET.exec(text)?.index;
    const ask = text.search(/\bfliskMenu\s*=(?!=)/);
    // the words of the page before it are not code: an apostrophe there would open a string
    if (ask >= 0) asks.push({ file, text: text.slice(0, ask).replace(/[^\n]/g, " ") + text.slice(ask) });
    else if (at !== undefined && IS_CABINET.test(text)) old.push({ file, text, at });
  }
  return { asks, old: asks.length ? [] : old };
}

/** How many rows of a site have a name only the running site knows. */
export const unread = (site) => site.flatMap(({ text }) => readRows(text).rows).filter((r) => r.label.value === undefined).length;

export function run({ files, read, cfg }) {
  const findings = [];
  let unknown = 0;
  const say = (faults) => { for (const { file, line, message } of faults) findings.push({ file, line, message: `menu-rows: ${message}. On purpose? Write \`${OPT_OUT} <reason>\` in the file` }); };
  const judge = (site) => { say(menuFaults(site, cfg?.site_menu)); unknown += unread(site); };
  for (const root of menuRoots(files)) judge(menuFiles(files, read, root));
  const { asks, old } = scriptMenus(files, read);
  judge(asks);
  say(old.slice(0, 1).map(({ file, text, at }) => ({ file, line: lineAt(text, at), message: "the signed-in cabinet has no Flisk side menu: set `window.fliskMenu = { folded: true }` on its page, which loads the shared header (not on a public page)" })));
  return { pass: findings.length === 0, findings, ...(unknown ? { unread: `${unknown} menu row${unknown === 1 ? "" : "s"} not read: the name is made while the site runs` } : {}) };
}

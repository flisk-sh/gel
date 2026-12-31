// What the Menu watch asks of a side menu once it is drawn (ADR 0097 part 2, ADR 0099). Pure: scripts/menu-watch.mjs builds the sites and opens
// them, lib/menu-watch-page.mjs reads a page. GEL never signs in anywhere: every answer a site gets here is made up.

import { TITLE } from "./site-watch.mjs";

/** Folded and phone need the menu to be used first; wide is what a computer shows. */
export const SHAPES = { wide: { width: 1280, height: 800 }, folded: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
export const TOUCH = 44, POINTER = 24; // px: a finger (Apple, Material), and WCAG 2.2 target size for a pointer

const LONG = "a-very-long-repository-name-that-somebody-really-has"; // 52 characters
const thing = (i) => {
  const name = i === 1 ? LONG : `shop-${i}`;
  return { id: `t${i}`, name, repo: `acme/${name}`, site: `shop${i}.example.com`, status: i === 2 ? "failed" : "live", sleeping: false, created_at: 1766000000000, deployments: [], secrets: [], done: [], url: "" };
};
/** state: { signedIn, things, open }: open is the thing whose page is shown. "needs you" opens the one whose last deploy failed. */
export const STATES = {
  "signed out": { signedIn: false, things: [] },
  empty: { signedIn: true, things: [] },
  "one project": { signedIn: true, things: [thing(3)], open: "t3" },
  "twelve projects": { signedIn: true, things: Array.from({ length: 12 }, (_, i) => thing(i + 1)), open: "t1" },
  "needs you": { signedIn: true, things: [thing(1), thing(2)], open: "t2" },
};

/**
 * The sites with a side menu. `dir` is where the site is in its repository, `base` what its build puts before every address, `start` its
 * first page with a menu and `project` the page of one project.
 *   kit:    built with vite, the menu is the shared kit.
 *   page:   a signed-in page with the script menu, a file; the same page signed out must have no menu.
 * `name` is what the script menu has to be called at its top; the kit takes it from the site itself. `before` writes files the site does not commit.
 *   render: a signed-in page with the script menu that the site's own code writes: [module, function, what it is given].
 */
const ME = { login: "sample" };
const USAGE = { totals: { requests: 0, input: 0, output: 0 }, today: {}, keys: [], daily: Array.from({ length: 30 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, requests: 0, input: 0, output: 0 })) };
export const SITES = [
  { repo: "platform", host: "platform.flisk.si", kit: true, project: "/p/ID" },
  { repo: "business", host: "business.flisk.si", kit: true, project: "/site/ID/customers" },
  { repo: "ship", host: "ship.flisk.si", dir: "web", kit: true, project: "/p/ID/links" },
  { repo: "trends", host: "trends.flisk.si", kit: true },
  { repo: "partners", host: "partners.flisk.si", kit: true, cookie: "__Host-flisk_ads_who=1.sample.reviewer" },
  { repo: "search", host: "search.flisk.si", dir: "web", kit: true, base: "/_console", start: "/console" },
  { repo: "grow", host: "grow.flisk.si", dir: "web", kit: true, start: "/example" },
  { repo: "host", host: "host.flisk.si", name: "Host", start: "/overview", render: ["src/console.js", "cabinetPage", { ...ME, origin: "https://host.flisk.si" }] },
  { repo: "fleet", host: "fleet.flisk.si", name: "Fleet", start: "/keys", before: ["run", "gen"], render: ["src/console.js", "cabinetPage", { ...ME, origin: "https://fleet.flisk.si", section: "keys", keys: [], pods: [] }] },
  { repo: "flisk-inference", host: "inference.flisk.si", name: "Inference", start: "/overview", page: "services/app/web/public/index.html", answers: { "/api/usage": USAGE, "/api/keys": [], "/api/status": { ok: true }, "/api/config": { name: "Flisk Inference", oauth: true } } },
];
// where a fault is fixed that every site of one kind of menu has: [its repository, what the sites have in common]
const SOURCES = { kit: ["portal-template", "made from kit/"], script: ["flisk.si", "with the menu of assets/side.js"] };
const kindOf = (repo) => (SITES.find((s) => s.repo === repo).kit ? "kit" : "script");

/** The made-up answer to one call: { status, json }. */
export function answer(path, state, site) {
  if (path === "/api/me" && (state.signedIn || site.kit)) return { status: 200, json: state.signedIn ? { id: 1, login: "sample", name: "sample" } : { login: null } };
  if (site.answers?.[path] && state.signedIn) return { status: 200, json: site.answers[path] };
  if (!state.signedIn) return { status: 401, json: { error: "Sign in", needs: "signin" } };
  if (path === "/api/practice") return { status: 200, json: { active: false } };
  return { status: 200, json: { projects: state.things, sites: state.things, apps: state.things } };
}

/** The runs of one site: every state wide, and the fullest one folded and on a phone. The script menu has no projects. */
export function runsOf(site) {
  if (!site.kit) return ["wide", "folded", "phone"].map((shape) => ({ state: "empty", shape })).concat(site.page ? [{ state: "signed out", shape: "wide", noMenu: true }] : []);
  const states = Object.keys(STATES).filter((s) => site.project || !STATES[s].open || s === "twelve projects");
  return [...states.map((state) => ({ state, shape: "wide" })), { state: "twelve projects", shape: "folded" }, { state: "twelve projects", shape: "phone" }];
}

const named = (row) => `"${(row.text || row.name || row.href || "a button").slice(0, 40)}"`;
const list = (rows, max = 4) => { const all = [...new Set(rows.map(named))]; return all.slice(0, max).join(", ") + (all.length > max ? ` and ${all.length - max} more` : ""); };
const isFull = (row, menu) => row.w >= menu.w * 0.7;

/**
 * The faults of one drawn menu, one text each: { key, text, who }, who being the rows it is about. The key says which fault it is without the names of rows, so the same
 * fault on two sites is known to be the same. shot: what lib/menu-watch-page.mjs read. run: { shape, noMenu }. site: one of SITES.
 */
export function judge(shot, { shape, noMenu = false }, { name } = {}) {
  const out = [], add = (key, text, who = []) => out.push({ key, text, who: who.map((w) => (typeof w === "string" ? w : named(w))) });
  if (noMenu) { if (shot.menu) add("public-menu", "a page for people who are not signed in shows the side menu"); return out; }
  if (!shot.menu) return [{ key: "no-menu", text: "there is no side menu", who: [] }];
  const { menu, rows, page } = shot;
  if (name && shape !== "folded" && !(rows[0]?.text ?? "").includes(name)) add("site-name", `the menu is called ${named(rows[0] ?? {})}, not "${name}"`);
  const lit = rows.filter((r) => r.current);
  if (lit.length > 1) add("two-lit", `${lit.length} rows are lit at once: ${list(lit)}`, lit);
  if (lit.length === 1 && lit[0].path !== undefined && lit[0].path !== shot.path) add("wrong-lit", `${named(lit[0])} is lit, and another page is open`, lit);
  const broken = rows.filter((r) => r.picture === "broken");
  const missing = shot.missing ?? [];
  if (broken.length || missing.length) add("picture", `a picture does not load: ${[...(broken.length ? [list(broken)] : []), ...missing.slice(0, 4)].join(", ")}`, [...broken, ...missing]);
  const nameless = rows.filter((r) => !r.name && !r.text);
  if (nameless.length) add("no-name", `${nameless.length} row${nameless.length === 1 ? "" : "s"} without a name: a screen reader says nothing there`, nameless);
  const wide = rows.filter((r) => r.out);
  if (wide.length) add("sticks-out", `sticks out of the menu: ${list(wide)}`, wide);
  if (shape !== "folded") {
    const cut = rows.filter((r) => r.cut);
    if (cut.length) add("cut", `cut off without dots: ${list(cut)}`, cut);
    // first-level rows have a picture or an icon in front of the words; a button with its words in the middle has no line to keep
    const first = rows.filter((r) => isFull(r, menu) && r.picture !== "none" && r.textX !== undefined && r.pictureX <= 24 && r.level === 1);
    const at = Map.groupBy ? Map.groupBy(first, (r) => r.textX) : first.reduce((m, r) => m.set(r.textX, [...(m.get(r.textX) ?? []), r]), new Map());
    const main = [...at].sort((a, b) => b[1].length - a[1].length)[0];
    const off = first.filter((r) => Math.abs(r.textX - main[0]) > 1);
    if (off.length) add("one-line", `the words do not start in one line: ${main[0]} px, but ${[...new Set(off.map((r) => `${r.textX} px at ${named(r)}`))].slice(0, 3).join(", ")}`, off);
  }
  if (shape === "phone") {
    const low = rows.filter((r) => isFull(r, menu) && r.h < TOUCH);
    if (low.length) add("touch", `rows on a phone are ${Math.min(...low.map((r) => r.h))} px high, under ${TOUCH}: ${list(low)}`, low);
    if (shot.escapeCloses === false) add("escape", "the Escape key does not close the menu on a phone");
  }
  const small = rows.filter((r) => r.isButton && Math.min(r.w, r.h) < POINTER);
  if (small.length) add("small-button", `a button under ${POINTER} px: ${list(small)}`, small);
  if (page?.covered?.length) add("covers", `the menu lies over the page's own ${page.covered.slice(0, 3).map((t) => `"${t.slice(0, 40)}"`).join(", ")}`, page.covered);
  if (page?.wider) add("wider", "with the menu the page is wider than the screen");
  return out;
}

/** Rows that stand in another order in one state than in another: what a person learned to find moves. The button that makes something
 * has no picture and may move: with nothing made yet it comes first. runs: [{ state, shape, shot }]. */
export function orderFaults(runs) {
  const seen = new Map(), out = [];
  for (const { state, shape, shot } of runs) {
    if (shape !== "wide" || !shot?.menu) continue;
    const names = [...new Set(shot.rows.filter((r) => r.level === 1 && r.path && r.text && r.picture === "ok").map((r) => r.text))];
    for (const [a, b] of names.flatMap((n, i) => names.slice(i + 1).map((m) => [n, m]))) {
      const other = seen.get(JSON.stringify([b, a]));
      if (other && other !== state) out.push({ key: "order", text: `"${a}" is above "${b}" (${state}), and below it (${other})` });
      seen.set(JSON.stringify([a, b]), seen.get(JSON.stringify([a, b])) ?? state);
    }
  }
  return out.slice(0, 1);
}

/**
 * The faults of one site: [{ key, text }], each said once with the states it was seen in. runs: [{ state, shape, noMenu, shot }].
 * before: the runs of the same site before a change. Then a fault counts only where a row has it that did not have it in that state.
 */
export function siteFaults(runs, site, before = null) {
  const by = new Map(), had = (run, f) => {
    const old = judge(before.find((b) => b.state === run.state && b.shape === run.shape).shot, run, site).find((o) => o.key === f.key);
    return Boolean(old) && f.who.every((w) => old.who.includes(w));
  };
  const order = before && orderFaults(before).length ? [] : orderFaults(runs);
  for (const run of runs) for (const f of judge(run.shot, run, site)) {
    if (before && had(run, f)) continue;
    const same = by.get(f.key);
    if (same) same.where.push(`${run.shape}, ${run.state}`); else by.set(f.key, { ...f, where: [`${run.shape}, ${run.state}`] });
  }
  return [...[...by.values()].map(({ key, text, where }) => ({ key, text: `${text} (${where[0]}${where.length > 1 ? ` and ${where.length - 1} more` : ""})` })), ...order];
}

// A result comes from a job that ran a site's own code, and what it says ends up in front of a coding agent. So a text keeps only
// plain characters and one line, and only the sites and faults known here are read.
const KEYS = new Set(["public-menu", "no-menu", "site-name", "two-lit", "wrong-lit", "picture", "no-name", "sticks-out", "cut", "one-line", "touch", "escape", "small-button", "covers", "wider", "order"]);
const plain = (text) => String(text).replace(/[^\p{L}\p{N} .,:()"'/_+@-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 300);
/** One site's result as the job that has a token may use it, or an error with the reason. */
export function readResult(text) {
  const { repo, checked, faults } = JSON.parse(text);
  const site = SITES.find((s) => s.repo === repo);
  if (!site) throw new Error("a result for a site this watch does not have");
  if (!Array.isArray(faults) || !Number.isInteger(checked)) throw new Error(`${repo}: not a result`);
  return { repo, checked, faults: faults.filter((f) => KEYS.has(f?.key)).map((f) => ({ key: f.key, text: plain(f.text) })) };
}

/** { "<repo>": ["…"] }: a fault that every site of the kit has is the template's, one of every cabinet is the
 * script's, and each is said once, there. The words at
 * the start are the ones the cloud fixer knows (AGENTS.md, Site watch). */
export function byRepo(results, org = "flisk-sh") {
  const out = {}, looked = (kind) => results.filter((r) => kindOf(r.repo) === kind && r.checked > 0);
  const say = (repo, text) => { const l = (out[`${org}/${repo}`] ??= []); if (!l.includes(text)) l.push(text); };
  for (const r of results) for (const f of r.faults) {
    const kind = kindOf(r.repo), same = looked(kind), [source, what] = SOURCES[kind];
    const isShared = same.length >= 3 && same.every((o) => o.faults.some((x) => x.key === f.key));
    if (!isShared) say(r.repo, `${TITLE} https://${SITES.find((s) => s.repo === r.repo).host}/ side menu: ${f.text}`);
    else if (r === same[0]) say(source, `${TITLE}s ${what}, all ${same.length} of them, side menu: ${f.text}`);
  }
  return out;
}

/** A site with no result today keeps the faults it had: a build that failed has not repaired its menu. */
export function keepUnseen(repos, before, results, org = "flisk-sh") {
  const unseen = SITES.filter((s) => !results.some((r) => r.repo === s.repo)).map((s) => `${org}/${s.repo}`);
  return { ...Object.fromEntries(unseen.filter((r) => Array.isArray(before[r])).map((r) => [r, before[r]])), ...repos };
}

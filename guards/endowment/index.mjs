// No node imports here: this file also runs in a browser. The endowment effect: people value a thing more once it is
// theirs. Does a visitor get something of their own, and keep it? What that thing is depends on the product (a saved
// chat, a page, an MCP call), so a repo says how to check it: a visit of the landing page, a count of what visitors
// made, or both. The weekly endowment workflow (`gel endowment --publish`, lib/endowment.mjs) publishes the result to
// the repo's `endowment` branch, where the guard reads it.
//   "endowment": {
//     "url": "https://example.com/",   // the landing page to visit, logged out: is what is typed still there on return?
//     "unit": "pages",                 // what "count" counts
//     "count": "node scripts/x.mjs",   // or a link: {"made": N, "kept": M}; a command prints it on its last line
//     "type": "https://example.org",   // optional: what to type there; default is a random text (or address)
//     "result": "docs/endowment.json", // optional: {"measuredAt": "...", "entries": [{"page","box","typed","kept"}]}
//     "max_age_days": 30               // optional: an older visit does not count
//   }
// It applies only when docs/gel.json has "endowment". No result yet, an old one, no box to type into, a text that is
// gone on the return visit, or nothing made at all = finding. "kept" is reported, not judged: no minimum is known yet.
export const name = "endowment";

const DEFAULT_RESULT = "docs/endowment.json";
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const obj = (x) => x != null && typeof x === "object" && !Array.isArray(x);
// The result path and the page come from files a pull request can write, and end up in findings that are printed to a CI
// log: no newline or control character gets through, so none of them can start a workflow command.
const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").slice(0, 200);

export function limits(cfg) {
  const c = obj(cfg?.endowment) ? cfg.endowment : {};
  return {
    resultFile: typeof c.result === "string" && c.result.trim() ? oneLine(c.result.trim()) : DEFAULT_RESULT,
    maxDays: fin(c.max_age_days) && c.max_age_days > 0 ? c.max_age_days : 30,
  };
}

const count = (v) => Number.isInteger(v) && v >= 0;

// One entry, a visit or a count -> what is wrong with it, or null. `gel endowment` prints this too.
export function judge(entry) {
  if (obj(entry) && "made" in entry) {
    const unit = oneLine(typeof entry.unit === "string" && entry.unit ? entry.unit : "things");
    if (!count(entry.made) || (entry.kept != null && (!count(entry.kept) || entry.kept > entry.made))) return `the count of ${unit} needs "made" and, at most that, "kept"`;
    return entry.made === 0 ? `no visitor has made any ${unit} yet` : null;
  }
  if (!obj(entry) || typeof entry.box !== "boolean") return "the entry is not a visit or a count: run `gel endowment` again";
  const page = typeof entry.page === "string" && entry.page ? oneLine(entry.page) : "the landing page";
  if (!entry.box) return `${page}: a logged-out visitor finds no box to type into, so they get nothing of their own before signing in`;
  if (!entry.kept) return `${page}: what a logged-out visitor typed is gone when they come back: save it before any sign-in`;
  return null;
}

export function run({ cfg, files, read, ctx }) {
  if (cfg?.status === "archived" || cfg?.noConfigFile || cfg?.endowment == null) return { pass: true, findings: [] };
  const findings = [];
  const lim = limits(cfg);
  const at = (file, message) => findings.push({ file, line: 0, message: `endowment: ${message}` });
  const done = () => ({ pass: findings.length === 0, findings });
  const { url, count: source, unit } = obj(cfg.endowment) ? cfg.endowment : {};
  if (!url && !source) at("docs/gel.json", `"endowment" needs a "url" (the landing page to visit), a "count" (what visitors made) or both`);
  if (url && !/^https?:\/\//.test(url)) at("docs/gel.json", `"endowment.url" must be the address of the landing page to visit`);
  if (source && !(typeof unit === "string" && unit.trim())) at("docs/gel.json", `"endowment.count" needs an "endowment.unit": what it counts (saved chats, pages, MCP calls)`);
  if (findings.length) return done();
  const raw = (files ?? []).includes(lim.resultFile) ? read?.(lim.resultFile) : null;
  if (raw == null) {
    at("docs/gel.json", `"${lim.resultFile}" is missing: call .github/workflows/endowment.yml of flisk-sh/gel on a schedule, or run \`gel endowment --write ${lim.resultFile}\``);
    return done();
  }
  let r;
  try { r = JSON.parse(raw); } catch { at(lim.resultFile, "the file is not valid JSON"); return done(); }
  const entries = Array.isArray(r?.entries) ? r.entries : [];
  if (entries.length === 0) { at(lim.resultFile, `the file has no "entries"`); return done(); }
  const now = ctx?.now ? Date.parse(ctx.now) : Date.now();
  const when = Date.parse(r.measuredAt);
  if (Number.isNaN(when)) at(lim.resultFile, `the file has no "measuredAt" date`);
  // a date ahead of now would never go stale; one day is allowed for a clock that runs ahead
  else if (when - now > 86400000) at(lim.resultFile, `"measuredAt" is in the future: it is not a real visit`);
  else if (now - when > lim.maxDays * 86400000) at(lim.resultFile, `visited ${Math.floor((now - when) / 86400000)} days ago (limit ${lim.maxDays}): the scheduled endowment workflow has not published a newer visit, read its last run`);
  if (url && !entries.some((e) => obj(e) && "box" in e)) at(lim.resultFile, "the landing page was not visited: run `gel endowment` again");
  if (source && !entries.some((e) => obj(e) && "made" in e)) at(lim.resultFile, `the ${oneLine(unit)} were not counted: run \`gel endowment\` again`);
  for (const e of entries) {
    const problem = judge(e);
    if (problem) at(lim.resultFile, problem);
  }
  return done();
}

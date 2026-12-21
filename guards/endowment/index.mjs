// No node imports here: this file also runs in a browser. The endowment effect: people value a thing more once it is
// theirs. On the landing page, before any sign-in, does a visitor get something of their own, and is it still there when
// they come back? The guard reads the answer of a real visit, made every week by the endowment workflow
// (`gel endowment --publish`, lib/endowment.mjs) and published to the repo's `endowment` branch. No analytics.
//   "endowment": {
//     "url": "https://example.com/",   // required: the landing page to visit, logged out
//     "type": "https://example.org",   // optional: what to type there; default is a random text (or address)
//     "result": "docs/endowment.json", // optional: {"measuredAt": "...", "entries": [{"page","box","typed","kept"}]}
//     "max_age_days": 30               // optional: an older visit does not count
//   }
// It applies only when docs/gel.json has "endowment". No visit yet, an old one, no box to type into, or a text that is
// gone on the return visit = finding.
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

// One visit -> what is wrong with it, or null. `gel endowment` prints this too.
export function judge(entry) {
  if (!obj(entry) || typeof entry.box !== "boolean") return "the entry is not a landing page visit: run `gel endowment` again";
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
  if (!obj(cfg.endowment) || !/^https?:\/\//.test(cfg.endowment.url ?? "")) {
    at("docs/gel.json", `"endowment.url" must be the address of the landing page to visit`);
    return done();
  }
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
  for (const e of entries) {
    const problem = judge(e);
    if (problem) at(lim.resultFile, problem);
  }
  return done();
}

// No node imports here: this file also runs in a browser. The endowment effect: people value a thing more once it is
// theirs. After first use, does the visitor own something of their own, and do they keep it? Flisk Analytics is
// cookieless (a visitor is a hash that changes daily), so nobody can be followed across days. The check counts owned
// THINGS, not people:
//   endowed share = endowed / visitors  (visitors who got something of their own before any sign-in wall)
//   kept rate     = kept / owned_aged   (owned things at least kept_after_days old that are still alive or used)
// The guard reads a MEASUREMENT, made by the scheduled endowment workflow (`gel endowment --measure --publish`), which
// publishes it to the repo's `endowment` branch. The newer of that copy and the committed result file is judged.
//   "endowment": {
//     "owned": "a docs/gel.json with the repo's own frozen baselines",  // required, at least 3 words: what the user owns after first use
//     "given_at": "first run, before any signup or payment",            // required, at least 3 words: when they get it
//     "url": "https://analytics.flisk.si/api/endowment?site=S&event=owned&days=30",  // what the measure reads
//     "measure": "node scripts/endowment.mjs",  // or: a shell command that writes the result file (wins over "url")
//     "result": "docs/endowment.json",   // optional, default docs/endowment.json:
//                                        //   {"measuredAt": "...", "entries": [{"event","days","visitors","endowed","owned_aged","kept","source"}]}
//     "max_age_days": 30,                // optional, default 30: an old measurement does not count
//     "min_visitors": 20,                // optional, default 20: fewer visitors and the endowed share is not judged
//     "min_owned": 10,                   // optional, default 10: fewer aged owned things and the kept rate is not judged
//     "kept_after_days": 28,             // optional, default 28: what "aged" means (the measure fills owned_aged with this)
//     "min_endowed_share": 0.1,          // optional, default 0.1 (provisional: pilots set the real value)
//     "min_kept_rate": 0.3,              // optional, default 0.3 (provisional: pilots set the real value)
//     "judge_after": "2027-01-20"        // optional: until this day the endowed share is published but not judged, because
//                                        //   visitors from before the site sent the event are still in its window
//   }
// owned_aged and kept are optional per entry (a site with no store of its own has none); when present, both are numbers
// and kept is not larger than owned_aged. It applies only when docs/gel.json has "endowment". Missing or stale
// measurement, bad numbers, a low endowed share or a low kept rate = finding. Few visitors or few aged owned things is
// NOT a finding: no data yet is an honest number.
export const name = "endowment";

const DEFAULT_RESULT = "docs/endowment.json";
const fin = (x) => typeof x === "number" && Number.isFinite(x);
const obj = (x) => x != null && typeof x === "object" && !Array.isArray(x);
const pct = (share) => `${Math.round(share * 100)}%`;
const words = (s) => (typeof s === "string" ? s.trim().split(/\s+/).filter(Boolean).length : 0);

// The result path and the event names come from files a pull request can write, and end up in findings that are printed to
// a CI log: no newline or control character gets through, so none of them can start a workflow command.
const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ");
const eventLabel = (v) => (typeof v === "string" && v ? v.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 40) : "?");

export function limits(cfg, now = Date.now()) {
  const c = obj(cfg?.endowment) ? cfg.endowment : {};
  const after = typeof c.judge_after === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.judge_after) ? Date.parse(c.judge_after) : NaN;
  return {
    collectingUntil: now < after ? c.judge_after : null,
    resultFile: typeof c.result === "string" && c.result.trim() ? oneLine(c.result.trim()) : DEFAULT_RESULT,
    maxDays: fin(c.max_age_days) && c.max_age_days > 0 ? c.max_age_days : 30,
    minVisitors: fin(c.min_visitors) && c.min_visitors > 0 ? c.min_visitors : 20,
    minOwned: fin(c.min_owned) && c.min_owned > 0 ? c.min_owned : 10,
    keptAfterDays: fin(c.kept_after_days) && c.kept_after_days > 0 ? c.kept_after_days : 28,
    minEndowed: fin(c.min_endowed_share) && c.min_endowed_share >= 0 ? c.min_endowed_share : 0.1,
    minKept: fin(c.min_kept_rate) && c.min_kept_rate >= 0 ? c.min_kept_rate : 0.3,
  };
}

// One event: its numbers and what is wrong with them. `gel endowment` prints these too.
export function judge(entry, lim) {
  const label = `event "${eventLabel(entry?.event)}"`;
  const none = (problems) => ({ label, endowedJudged: false, keptJudged: false, endowedShare: null, keptRate: null, problems });
  if (!obj(entry) || !fin(entry.visitors) || !fin(entry.endowed) || entry.visitors < 0 || entry.endowed < 0 || entry.endowed > entry.visitors) {
    return none([`${label}: needs "visitors" and "endowed" as numbers, with endowed no larger than visitors`]);
  }
  const hasAged = entry.owned_aged != null, hasKept = entry.kept != null;
  if (hasAged || hasKept) {
    if (!fin(entry.owned_aged) || !fin(entry.kept) || entry.owned_aged < 0 || entry.kept < 0 || entry.kept > entry.owned_aged) {
      return none([`${label}: "owned_aged" and "kept" go together, as numbers, with kept no larger than owned_aged`]);
    }
  }
  const problems = [];
  const endowedShare = entry.visitors > 0 ? entry.endowed / entry.visitors : null;
  const endowedJudged = !lim.collectingUntil && entry.visitors >= lim.minVisitors && endowedShare != null;
  const keptRate = hasAged && entry.owned_aged > 0 ? entry.kept / entry.owned_aged : null;
  const keptJudged = hasAged && entry.owned_aged >= lim.minOwned && keptRate != null;
  if (endowedJudged && endowedShare < lim.minEndowed) {
    problems.push(`${label}: ${entry.endowed} of ${entry.visitors} visitors (${pct(endowedShare)}) got something of their own (at least ${pct(lim.minEndowed)} expected): ${entry.endowed === 0 ? "check first that the site sends the event at all, then " : ""}give them the thing earlier, before any sign-in wall`);
  }
  if (keptJudged && keptRate < lim.minKept) {
    problems.push(`${label}: ${entry.kept} of ${entry.owned_aged} owned things older than ${lim.keptAfterDays} days (${pct(keptRate)}) are still kept (at least ${pct(lim.minKept)} expected): what people own is not worth coming back to`);
  }
  return { label, endowedJudged, keptJudged, endowedShare, keptRate, problems };
}

// Five grades, lowest first (lib/grades.mjs ladder). A pass is "passed" or above; "bad" is a fail.
//   bad         a finding
//   passed      no finding, but nothing judged yet (too few visitors)
//   good        the endowed share is judged and met
//   high        the kept rate is judged and met too
//   super high  high, measured within 7 days, and both numbers at least 1.5 times their minimum
// null means there is nothing to grade: no "endowment" key, an archived repo or no config file.
export const GRADES = ["bad", "passed", "good", "high", "super high"];
const applies = (cfg) => cfg?.status !== "archived" && !cfg?.noConfigFile && cfg?.endowment != null;

export function grade(a) {
  if (!applies(a?.cfg)) return { grade: null, why: 'no "endowment" in docs/gel.json' };
  const res = run(a);
  if (!res.pass) return { grade: "bad", findings: res.findings.length };
  const lim = limits(a.cfg, a.ctx?.now ? Date.parse(a.ctx.now) : Date.now());
  let r = {};
  try { r = JSON.parse(a.read?.(lim.resultFile) ?? "{}"); } catch { r = {}; }
  const verdicts = (Array.isArray(r?.entries) ? r.entries : []).map((e) => judge(e, lim));
  const shares = verdicts.filter((v) => v.endowedJudged).map((v) => v.endowedShare);
  const rates = verdicts.filter((v) => v.keptJudged).map((v) => v.keptRate);
  if (shares.length === 0) return { grade: "passed", why: lim.collectingUntil ? `collecting until ${lim.collectingUntil}` : `no event has ${lim.minVisitors} visitors yet` };
  if (rates.length === 0) return { grade: "good", why: `no event has ${lim.minOwned} aged owned things yet` };
  const now = a.ctx?.now ? Date.parse(a.ctx.now) : Date.now();
  const ageDays = (now - Date.parse(r.measuredAt)) / 86400000;
  const strong = Math.min(...shares) >= 1.5 * lim.minEndowed - 1e-9 && Math.min(...rates) >= 1.5 * lim.minKept - 1e-9; // 1e-9: 1.5 * 0.1 is not exactly 0.15
  if (strong && ageDays <= 7) return { grade: "super high" };
  return { grade: "high", why: strong ? "super high needs a measurement from the last 7 days" : "super high needs both numbers at 1.5 times their minimum" };
}

export function run({ cfg, files, read, ctx }) {
  if (!applies(cfg)) return { pass: true, findings: [] };
  const findings = [];
  const lim = limits(cfg, ctx?.now ? Date.parse(ctx.now) : Date.now());
  const at = (file, message) => findings.push({ file, line: 0, message: `endowment: ${message}` });
  if (!obj(cfg.endowment)) { at("docs/gel.json", `"endowment" must be an object ({"owned": "...", "given_at": "..."})`); return { pass: false, findings }; }
  if (words(cfg.endowment.owned) < 3) at("docs/gel.json", `"endowment.owned" needs at least 3 words: say what the user owns after first use`);
  if (words(cfg.endowment.given_at) < 3) at("docs/gel.json", `"endowment.given_at" needs at least 3 words: say when they get it (before any sign-in wall)`);
  const raw = (files ?? []).includes(lim.resultFile) ? read?.(lim.resultFile) : null;
  if (raw == null) {
    at("docs/gel.json", `"${lim.resultFile}" is missing: the endowment workflow publishes it (set "endowment.url" or "endowment.measure" and call .github/workflows/endowment.yml of flisk-sh/gel on a schedule, see docs/loops.md in flisk-sh/gel)`);
    return { pass: false, findings };
  }
  let r;
  try { r = JSON.parse(raw); } catch { at(lim.resultFile, "the file is not valid JSON"); return { pass: false, findings }; }
  const entries = Array.isArray(r?.entries) ? r.entries : [];
  if (entries.length === 0) { at(lim.resultFile, `the file has no "entries"`); return { pass: false, findings }; }
  const now = ctx?.now ? Date.parse(ctx.now) : Date.now();
  const when = Date.parse(r.measuredAt);
  if (Number.isNaN(when)) at(lim.resultFile, `the file has no "measuredAt" date`);
  // a date ahead of now would never go stale; one day is allowed for a clock that runs ahead
  else if (when - now > 86400000) at(lim.resultFile, `"measuredAt" is in the future: it is not a real measurement`);
  else if (now - when > lim.maxDays * 86400000) at(lim.resultFile, `measured ${Math.floor((now - when) / 86400000)} days ago (limit ${lim.maxDays}): the scheduled endowment workflow has not published a newer one, read its last run`);
  for (const e of entries) for (const p of judge(e, lim).problems) at(lim.resultFile, p);
  return { pass: findings.length === 0, findings };
}

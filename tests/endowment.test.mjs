// endowment: after first use, does the visitor own something of their own, and do they keep it? Too small a share of
// visitors with their own thing, or too few of those things kept, is a finding; few visitors is not. The guard only
// speaks to a repo that declared "endowment".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grade, judge, limits, run } from "../guards/endowment/index.mjs";

const OWN = { owned: "a docs/gel.json with the repo's own frozen baselines", given_at: "first run, before any signup or payment" };
const NOW = "2026-12-21T12:00:00Z";
const entry = (o = {}) => ({ event: "owned", days: 30, visitors: 480, endowed: 120, owned_aged: 40, kept: 22, ...o });
// a repo in memory: cfg, the entries of docs/endowment.json and when they were measured
function repo(endowment, entries, { measuredAt = "2026-12-20T10:00:00Z", file = "docs/endowment.json", cfg = {} } = {}) {
  const store = entries == null ? {} : { [file]: JSON.stringify({ measuredAt, entries }) };
  return { cfg: { endowment, ...cfg }, files: Object.keys(store), read: (f) => store[f] ?? null, ctx: { now: NOW } };
}
const messages = (r) => r.findings.map((f) => f.message);

test("the guard file has no node import, so it can run in a browser", () => {
  const src = readFileSync(new URL("../guards/endowment/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /^\s*import\b/m);
});

test("limits: defaults, and what a config changes", () => {
  assert.deepEqual(limits({}), { collectingUntil: null, resultFile: "docs/endowment.json", maxDays: 30, minVisitors: 20, minOwned: 10, keptAfterDays: 28, minEndowed: 0.1, minKept: 0.3 });
  assert.deepEqual(limits({ endowment: OWN }), limits({}));
  assert.deepEqual(limits({ endowment: true }), limits({}));
  const own = limits({ endowment: { result: " docs/own.json ", max_age_days: 7, min_visitors: 50, min_owned: 5, kept_after_days: 14, min_endowed_share: 0.25, min_kept_rate: 0.5 } });
  assert.deepEqual(own, { collectingUntil: null, resultFile: "docs/own.json", maxDays: 7, minVisitors: 50, minOwned: 5, keptAfterDays: 14, minEndowed: 0.25, minKept: 0.5 });
  // nonsense falls back to the default; a limit of zero is allowed for a share, not for a count
  assert.deepEqual(limits({ endowment: { max_age_days: -1, min_visitors: 0, min_owned: "9", kept_after_days: NaN, min_endowed_share: -0.2, min_kept_rate: "x" } }), limits({}));
  assert.equal(limits({ endowment: { min_endowed_share: 0, min_kept_rate: 0 } }).minEndowed, 0);
  assert.equal(limits({ endowment: { min_kept_rate: 0 } }).minKept, 0);
});

test("quiet without the key, for an archived repo and for a repo with no config file", () => {
  assert.deepEqual(run({ cfg: {}, files: [], read: () => null, ctx: { now: NOW } }), { pass: true, findings: [] });
  assert.deepEqual(run({ cfg: undefined, files: [] }), { pass: true, findings: [] });
  assert.equal(run({ cfg: { endowment: {}, status: "archived" }, files: [], read: () => null }).pass, true);
  assert.equal(run({ cfg: { endowment: {}, noConfigFile: true }, files: [], read: () => null }).pass, true);
  assert.equal(grade({ cfg: { endowment: {}, status: "archived" }, files: [] }).grade, null);
  assert.equal(grade({ cfg: { endowment: {}, noConfigFile: true }, files: [] }).grade, null);
});

test("a measurement with both numbers met passes", () => {
  const r = run(repo(OWN, [entry()]));
  assert.deepEqual(r, { pass: true, findings: [] });
});

test("owned and given_at each need at least 3 words", () => {
  for (const [cfg, key] of [[{ given_at: OWN.given_at }, "owned"], [{ ...OWN, owned: "a baseline" }, "owned"], [{ ...OWN, owned: "  " }, "owned"], [{ ...OWN, owned: 7 }, "owned"],
    [{ owned: OWN.owned }, "given_at"], [{ ...OWN, given_at: "at signup" }, "given_at"]]) {
    const r = run(repo(cfg, [entry()]));
    assert.equal(r.pass, false, JSON.stringify(cfg));
    assert.equal(r.findings.length, 1);
    assert.equal(r.findings[0].file, "docs/gel.json");
    assert.equal(r.findings[0].line, 0);
    assert.match(r.findings[0].message, new RegExp(`^endowment: "endowment\\.${key}" needs at least 3 words`));
  }
  const both = run(repo({}, [entry()]));
  assert.equal(both.findings.length, 2);
});

test("endowment must be an object", () => {
  const r = run({ cfg: { endowment: true }, files: [], read: () => null, ctx: { now: NOW } });
  assert.equal(r.pass, false);
  assert.match(r.findings[0].message, /"endowment" must be an object/);
});

test("the result file must exist, parse, have entries and a measuredAt date", () => {
  const missing = run(repo(OWN, null));
  assert.equal(missing.pass, false);
  assert.equal(missing.findings[0].file, "docs/gel.json");
  assert.match(missing.findings[0].message, /"docs\/endowment\.json" is missing: the endowment workflow publishes it \(set "endowment\.url" or "endowment\.measure"/);
  // a file in the repo but under another name is still missing; the config can point at it
  assert.match(messages(run(repo(OWN, [entry()], { file: "docs/other.json" })))[0], /is missing/);
  assert.equal(run(repo({ ...OWN, result: "docs/other.json" }, [entry()], { file: "docs/other.json" })).pass, true);

  const junk = run({ ...repo(OWN, [entry()]), read: () => "{ nope" });
  assert.equal(junk.pass, false);
  assert.deepEqual([junk.findings[0].file, junk.findings[0].line, junk.findings[0].message], ["docs/endowment.json", 0, "endowment: the file is not valid JSON"]);

  assert.match(messages(run(repo(OWN, [])))[0], /the file has no "entries"/);
  assert.match(messages(run({ ...repo(OWN, [entry()]), read: () => "[]" }))[0], /no "entries"/);
  assert.match(messages(run(repo(OWN, [entry()], { measuredAt: "last week" })))[0], /no "measuredAt" date/);
  assert.match(messages(run(repo(OWN, [entry()], { measuredAt: null })))[0], /no "measuredAt" date/);
});

test("a measurement older than max_age_days is a finding, exactly at the limit is not", () => {
  const old = run(repo(OWN, [entry()], { measuredAt: "2026-10-31T10:00:00Z" }));
  assert.equal(old.pass, false);
  assert.match(old.findings[0].message, /measured 51 days ago \(limit 30\): the scheduled endowment workflow has not published a newer one/);
  assert.equal(old.findings[0].file, "docs/endowment.json");
  assert.equal(run(repo(OWN, [entry()], { measuredAt: "2026-11-21T12:00:00Z" })).pass, true);
  assert.equal(run(repo({ ...OWN, max_age_days: 3 }, [entry()], { measuredAt: "2026-12-10T10:00:00Z" })).pass, false);
});

test("judge: a low endowed share is a problem once enough visitors came", () => {
  const lim = limits({});
  const v = judge(entry({ visitors: 100, endowed: 4, owned_aged: 0, kept: 0 }), lim);
  assert.equal(v.endowedJudged, true);
  assert.equal(v.keptJudged, false);
  assert.equal(v.endowedShare, 0.04);
  assert.equal(v.label, 'event "owned"');
  assert.match(v.problems[0], /^event "owned": 4 of 100 visitors \(4%\) got something of their own \(at least 10% expected\)/);
  // exactly at the minimum passes
  assert.deepEqual(judge(entry({ visitors: 100, endowed: 10, owned_aged: 0, kept: 0 }), lim).problems, []);
  assert.match(messages(run(repo(OWN, [entry({ visitors: 100, endowed: 4 })])))[0], /4 of 100 visitors/);
  assert.equal(run(repo({ ...OWN, min_endowed_share: 0.5 }, [entry()])).pass, false);
});

test("judge: a low kept rate is a problem once enough owned things are old enough", () => {
  const lim = limits({});
  const v = judge(entry({ owned_aged: 20, kept: 2 }), lim);
  assert.equal(v.keptJudged, true);
  assert.equal(v.keptRate, 0.1);
  assert.equal(v.endowedJudged, true);
  assert.match(v.problems[0], /^event "owned": 2 of 20 owned things older than 28 days \(10%\) are still kept \(at least 30% expected\)/);
  assert.deepEqual(judge(entry({ owned_aged: 10, kept: 3 }), lim).problems, []);
  assert.match(messages(run(repo({ ...OWN, kept_after_days: 14 }, [entry({ owned_aged: 20, kept: 2 })])))[0], /older than 14 days/);
  // both numbers low: two findings
  assert.equal(run(repo(OWN, [entry({ visitors: 100, endowed: 1, owned_aged: 20, kept: 0 })])).findings.length, 2);
});

test("few visitors or few aged owned things is not a finding", () => {
  const lim = limits({});
  const few = judge(entry({ visitors: 19, endowed: 0, owned_aged: 9, kept: 0 }), lim);
  assert.deepEqual([few.endowedJudged, few.keptJudged, few.problems], [false, false, []]);
  assert.equal(few.endowedShare, 0);
  assert.equal(few.keptRate, 0);
  assert.equal(run(repo(OWN, [entry({ visitors: 19, endowed: 0, owned_aged: 9, kept: 0 })])).pass, true);
  // no visitors at all
  const zero = judge(entry({ visitors: 0, endowed: 0 }), lim);
  assert.deepEqual([zero.endowedJudged, zero.endowedShare, zero.problems], [false, null, []]);
  // a site with no store of its own: no owned_aged, no kept
  const bare = judge({ event: "owned", days: 30, visitors: 100, endowed: 40 }, lim);
  assert.deepEqual([bare.endowedJudged, bare.keptJudged, bare.keptRate, bare.problems], [true, false, null, []]);
  // 0 owned things at min_owned 10 is not judged either
  assert.equal(judge(entry({ owned_aged: 0, kept: 0 }), lim).keptJudged, false);
});

test("bad numbers are a finding", () => {
  const lim = limits({});
  for (const bad of [
    { visitors: -5, endowed: -1 }, { visitors: 50, endowed: 80 }, { visitors: "100", endowed: 10 }, { visitors: null, endowed: 1 },
    { visitors: NaN, endowed: 1 }, { visitors: 100, endowed: undefined },
    { owned_aged: 10, kept: 12 }, { owned_aged: -1, kept: -2 }, { owned_aged: 20, kept: undefined }, { owned_aged: undefined, kept: 4 }, { owned_aged: "20", kept: 4 },
  ]) {
    const v = judge(entry(bad), lim);
    assert.equal(v.problems.length, 1, JSON.stringify(bad));
    assert.deepEqual([v.endowedJudged, v.keptJudged, v.endowedShare, v.keptRate], [false, false, null, null]);
    assert.equal(run(repo(OWN, [entry(bad)])).pass, false, JSON.stringify(bad));
  }
  assert.match(judge(entry({ visitors: 50, endowed: 80 }), lim).problems[0], /needs "visitors" and "endowed" as numbers, with endowed no larger than visitors/);
  assert.match(judge(entry({ owned_aged: 10, kept: 12 }), lim).problems[0], /"owned_aged" and "kept" go together/);
  for (const junk of [null, "x", 7, []]) assert.equal(judge(junk, lim).problems.length, 1);
  assert.equal(judge({ visitors: 5, endowed: 5 }, lim).label, 'event "?"');
  assert.equal(run(repo(OWN, [null])).pass, false);
});

test("each event is judged on its own, and each problem names its event", () => {
  const r = run(repo(OWN, [entry(), entry({ event: "saved", visitors: 100, endowed: 2, owned_aged: 0, kept: 0 })]));
  assert.equal(r.findings.length, 1);
  assert.match(r.findings[0].message, /event "saved": 2 of 100 visitors/);
});

test("grade: null when there is nothing to grade", () => {
  const g = grade({ cfg: {}, files: [], read: () => null, ctx: { now: NOW } });
  assert.equal(g.grade, null);
  assert.match(g.why, /no "endowment"/);
});

test("grade: bad on any finding", () => {
  assert.equal(grade(repo(OWN, null)).grade, "bad");
  assert.equal(grade(repo({ owned: "x" }, [entry()])).grade, "bad");
  assert.equal(grade(repo(OWN, [entry({ visitors: 100, endowed: 1 })])).grade, "bad");
  assert.equal(grade(repo(OWN, [entry({ owned_aged: 20, kept: 1 })])).grade, "bad");
  assert.equal(grade(repo(OWN, [entry()], { measuredAt: "2026-10-01T00:00:00Z" })).grade, "bad");
  assert.equal(grade(repo(OWN, null)).findings, 1);
});

test("grade: passed when nothing is judged yet", () => {
  const g = grade(repo(OWN, [entry({ visitors: 12, endowed: 0, owned_aged: 0, kept: 0 })]));
  assert.equal(g.grade, "passed");
  assert.match(g.why, /no event has 20 visitors yet/);
});

test("grade: good when the endowed share is judged and met, and there is no kept rate to judge", () => {
  assert.equal(grade(repo(OWN, [{ event: "owned", days: 30, visitors: 100, endowed: 60 }])).grade, "good");
  const few = grade(repo(OWN, [entry({ owned_aged: 4, kept: 0 })]));
  assert.equal(few.grade, "good");
  assert.match(few.why, /no event has 10 aged owned things yet/);
});

test("grade: high when the kept rate is judged and met too", () => {
  // 12% endowed and 35% kept: both over their minimum, neither at 1.5 times it
  const g = grade(repo(OWN, [entry({ visitors: 100, endowed: 12, owned_aged: 20, kept: 7 })]));
  assert.equal(g.grade, "high");
  assert.match(g.why, /1\.5 times/);
});

test("grade: high, not super high, when the measurement is more than 7 days old", () => {
  const g = grade(repo(OWN, [entry({ visitors: 100, endowed: 50, owned_aged: 20, kept: 15 })], { measuredAt: "2026-12-10T10:00:00Z" }));
  assert.equal(g.grade, "high");
  assert.match(g.why, /last 7 days/);
});

test("grade: super high when fresh and both numbers are at least 1.5 times their minimum", () => {
  // minimums 0.1 and 0.3: 1.5x is 0.15 and 0.45; the edge counts
  assert.equal(grade(repo(OWN, [entry({ visitors: 100, endowed: 15, owned_aged: 20, kept: 9 })])).grade, "super high");
  assert.equal(grade(repo(OWN, [entry({ visitors: 100, endowed: 14, owned_aged: 20, kept: 9 })])).grade, "high");
  assert.equal(grade(repo(OWN, [entry({ visitors: 100, endowed: 15, owned_aged: 20, kept: 8 })])).grade, "high");
  // exactly 7 days old still counts
  assert.equal(grade(repo(OWN, [entry({ visitors: 100, endowed: 50, owned_aged: 20, kept: 15 })], { measuredAt: "2026-12-14T12:00:00Z" })).grade, "super high");
  // the minimums of the repo move the bar
  assert.equal(grade(repo({ ...OWN, min_endowed_share: 0.4 }, [entry({ visitors: 100, endowed: 50, owned_aged: 20, kept: 15 })])).grade, "high");
});

test("grade: with more than one event, the weakest judged number decides", () => {
  const strong = entry({ visitors: 100, endowed: 50, owned_aged: 20, kept: 15 });
  const weak = entry({ event: "saved", visitors: 100, endowed: 11, owned_aged: 20, kept: 7 });
  assert.equal(grade(repo(OWN, [strong])).grade, "super high");
  assert.equal(grade(repo(OWN, [strong, weak])).grade, "high");
  // an event that is not judged does not pull the grade down
  assert.equal(grade(repo(OWN, [strong, entry({ event: "tiny", visitors: 3, endowed: 0, owned_aged: 0, kept: 0 })])).grade, "super high");
});

test("a measuredAt in the future is a finding, so it cannot stay fresh forever", () => {
  const r = repo(OWN, [entry()], { measuredAt: "9999-01-01T00:00:00Z" });
  assert.ok(messages(run(r)).some((m) => /in the future/.test(m)));
  assert.equal(grade(r).grade, "bad");
  // a clock a few hours ahead is not a finding
  assert.equal(run(repo(OWN, [entry()], { measuredAt: "2026-12-21T18:00:00Z" })).pass, true);
});

test("event names and the result path cannot put a new line or a control character into a finding", () => {
  const bad = "x\n::error::pwned\u001b[31m";
  const printed = [
    ...messages(run(repo(OWN, [entry({ event: bad, endowed: 0 })]))),
    ...messages(run(repo({ ...OWN, result: `docs/${bad}.json` }, null))),
  ];
  assert.equal(printed.length, 2);
  for (const m of printed) assert.doesNotMatch(m, /[\u0000-\u001f]/);
});

test("before judge_after the share is published but not judged; from that day it is", async () => {
  const { judge, limits, grade } = await import("../guards/endowment/index.mjs");
  const cfg = { endowment: { owned: "a saved chat here", given_at: "at the first answer", judge_after: "2027-01-20" } };
  const entry = { event: "owned", visitors: 138, endowed: 0 };
  assert.deepEqual(judge(entry, limits(cfg, Date.parse("2027-01-19"))).problems, []);
  assert.match(judge(entry, limits(cfg, Date.parse("2027-01-20"))).problems[0], /0 of 138 visitors.*sends the event at all/);
  const files = ["docs/endowment.json"];
  const read = () => JSON.stringify({ measuredAt: "2026-12-21T00:00:00Z", entries: [entry] });
  assert.deepEqual(grade({ cfg, files, read, ctx: { now: "2026-12-22T00:00:00Z" } }), { grade: "passed", why: "collecting until 2027-01-20" });
});

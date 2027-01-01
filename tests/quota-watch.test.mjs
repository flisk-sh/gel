import { test } from "node:test";
import assert from "node:assert/strict";
import { LISTS, body, judge, perHourNow, projected, quiet, judgeRows, rowsBody, namesOf, withNames } from "../lib/quota-watch.mjs";

const at = (h) => new Date(`2026-12-21T${h}:00Z`);

test("a quiet day is the lower quartile, so bad days in the week do not hide a jump", () => {
  assert.equal(quiet([38008, 35892, 30015, 7334, 5637, 8016, 9000]), 7334);
  assert.equal(quiet([]), 0);
});
test("the day is projected from the last three full hours", () => {
  assert.equal(projected(30_000, [9000, 1000, 2000, 3000], at("12:00")), 54_000);
  assert.equal(projected(500, [], at("00:20")), 500);
});
test("a normal day raises nothing", () => {
  const v = judge({ today: { citable: 3323, "flisk-search": 4954 }, before: { citable: [8016, 5637], "flisk-search": [7392, 6610] }, hours: [800, 700, 900], now: at("10:00") });
  assert.equal(v.alarm, false);
});
test("one Worker at three times its quiet day raises, while the account still has room", () => {
  const v = judge({ today: { citable: 23_000, ranker: 3000 }, before: { citable: [38008, 35892, 30015, 7334, 5637, 8016, 9000] }, hours: [1000, 1000, 1000], now: at("13:00") });
  assert.equal(v.total, false);
  assert.deepEqual(v.jumps.map((w) => w.script), ["citable"]);
});
test("a Worker nobody saw before raises at the floor, not under it", () => {
  assert.equal(judge({ today: { fresh: 4999 }, now: at("10:00") }).alarm, false);
  assert.equal(judge({ today: { fresh: 5000 }, now: at("10:00") }).alarm, true);
});
test("a busy pace raises before the limit, and so does a missing list", () => {
  assert.equal(judge({ today: { a: 30_000 }, before: { a: [30_000] }, hours: [5000, 5000, 5000], now: at("10:00") }).total, true);
  assert.equal(judge({ today: { a: 10 }, missing: ["https://x/list.json"], now: at("10:00") }).alarm, true);
});
test("the public text hides a private Worker", () => {
  const v = judge({ today: { hidden: 9000 }, now: at("10:00") });
  const text = body(v, [["hidden", 9000]], () => "a private Worker", at("10:00"));
  assert.doesNotMatch(text, /hidden/);
  assert.match(text, /\*\*a private Worker\*\* has 9,000 requests today/);
});

// The hosts named in the zone's redirect rules. One that is missing here can lose its files without anybody being told.
test("every connector that Claude is redirected on has both list files watched", () => {
  const hosts = ["citable", "search", "readme", "build", "mail-score", "eol-check", "link-preview", "real-package", "pin-check"];
  assert.deepEqual([...LISTS].sort(), hosts.flatMap((h) =>
    [`https://${h}.flisk.si/mcp-lists/claude-code-discover.json`, `https://${h}.flisk.si/mcp-lists/claude-code-tools.json`]).sort());
});

test("the issue shows what runs now, so a scraper that stopped does not hide what spends the rest of the day", () => {
  const pace = perHourNow({ videos: 30, search: 1200, idle: 0 }, 3);
  assert.deepEqual(pace, [["search", 400], ["videos", 10]]);
  assert.deepEqual(perHourNow({ search: 5 }, 0), []);
  const v = judge({ today: { videos: 59_000, search: 5000 }, now: at("15:00") });
  assert.match(body(v, [["videos", 59_000]], (s) => s, at("15:00"), pace), /per hour[\s\S]*\| search \| 400 \|\n\| videos \| 10 \|\n\nWhat to do/);
  assert.doesNotMatch(body(v, [["videos", 59_000]], (s) => s, at("15:00")), /per hour/);
});

test("storage rows: the ledger's growth is told the day before it takes the account down, and a normal day is not", () => {
  const day = (read, written = 13_000) => [{ script: "gel-ledger", read, written }, { script: "flisk-search", read: 300, written: 300 }];
  assert.deepEqual(judgeRows(day(300_000), at("12:00")).close, []);
  assert.deepEqual(judgeRows(day(400_000), at("01:00")).close, [], "one busy hour after midnight says little");
  const [c] = judgeRows(day(2_600_000), at("21:00")).close; // Dec 25
  assert.equal(c.what, "read");
  assert.equal(judgeRows(day(2_000_000), at("12:00")).close[0].end, 4_000_600);
  assert.equal(judgeRows(day(0, 60_000), at("20:00")).close[0].what, "written");
  const text = rowsBody({ close: [c] }, (s) => (s === "gel-ledger" ? s : "a private Worker"), at("21:00"));
  assert.match(text, /@odykyi[\s\S]*Rows read: 2,600,300[\s\S]*\| gel-ledger \| 2,600,000 \|\n\| a private Worker \| 300 \|/);
});

test("a run that GitHub refuses keeps the names the run before it found, and never writes a hidden Worker's script name (1 Jan 2027)", () => {
  const shown = { voto: "voto", "flisk-ads": "flisk-ads", "some-private-script": "a private Worker" };
  const text = withNames("a body", shown);
  assert.deepEqual(namesOf(text), { voto: "voto", "flisk-ads": "flisk-ads" });
  assert.ok(!text.includes("some-private-script"), "the public issue gets only the names a public repository gave");
  assert.equal(withNames("a body", { "some-private-script": "a private Worker" }), "a body");
  assert.equal(withNames("a body", { voto: "voto" }), 'a body\n<!-- worker names {"voto":"voto"} -->\n');
  assert.deepEqual(namesOf("no comment at all"), {});
  assert.deepEqual(namesOf("<!-- worker names {broken -->"), {});
});

test("requests to Durable Objects are counted beside their rows, and the Worker that asks is named (1 Jan 2027)", () => {
  const day = [
    { script: "gel-ledger", read: 300, written: 300 },
    { script: "flisk-search", requests: 70_000 },
    { script: "citable", requests: 900 },
  ];
  assert.deepEqual(judgeRows([{ script: "citable", requests: 20_000 }], at("12:00")).close, []);
  const { close } = judgeRows(day, at("12:00"));
  assert.deepEqual(close.map((c) => c.what), ["requests"]);
  assert.deepEqual(close[0].top[0], ["flisk-search", 70_000]);
  assert.match(rowsBody({ close }, (s) => s, at("12:00")), /\*\*Requests to objects: 70,900\*\* of 100,000[\s\S]*\| flisk-search \| 70,000 \|/);
});

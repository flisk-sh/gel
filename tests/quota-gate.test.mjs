import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL, CALM, MAX_HOSTS, NAME, NEVER, body, decide, decideAll, describe, expression, gated, heading, jumped, meets, pageVisits } from "../lib/quota-gate.mjs";

const at = (t) => new Date(`2026-12-25T${t}:00Z`);
const videos = { host: "videos.flisk.si", requests: 1523, share: 0.9 };

test("the scraper of Dec 25 opens the gate at 03:00, and the busy Workers of that day do not", () => {
  const before = { "flisk-videos": [5222, 32066, 197, 210, 190, 230, 268], fleet: [2088, 1669, 2100, 1900, 2000, 1800, 1750], "flisk-search": [9653, 10599, 9000, 8000, 7392, 6610, 7000] };
  assert.deepEqual(jumped({ "flisk-videos": 775, fleet: 100, "flisk-search": 300 }, before), []);
  assert.deepEqual(jumped({ "flisk-videos": 1523, fleet: 883, "flisk-search": 1039 }, before).map((w) => w.script), ["flisk-videos"]);
});
test("a jump of page visits is gated; Claude's connector calls, a skipped site and sign-in are left alone", () => {
  assert.deepEqual(Object.keys(decide({ suspects: [videos], now: at("03:00") }).next), ["videos.flisk.si"]);
  for (const [suspect, skip] of [[{ ...videos, share: 0.1 }, []], [videos, ["videos.flisk.si"]], [{ ...videos, host: "login.flisk.si" }, []], [{ ...videos, share: NaN }, []]]) {
    const d = decide({ suspects: [suspect], skip, now: at("03:00") });
    assert.deepEqual([d.next, d.left.length], [{}, 1]);
  }
});
test("a Worker's jump does not gate a site that hardly anyone visited (flisk.sh, Dec 26, 14:44 UTC)", () => {
  const d = decide({ suspects: [{ host: "flisk.sh", requests: 15, share: 0.53 }], now: at("14:44") });
  assert.deepEqual(d.next, {});
  assert.match(d.left[0].why, /somewhere else/);
});

test("a terminal can install Flisk while the site is gated", () => {
  const text = expression(["flisk.sh"]);
  for (const path of ["/install.sh", "/install.ps1", "/install", "/install/jekyll"]) assert.ok(!meets({ path, userAgent: "curl/8.5.0" }), path);
  for (const part of ['"/install"', '"/install/jekyll"', '".sh"', '".ps1"']) assert.ok(text.includes(part), part);
  assert.ok(meets({ path: "/docs/", userAgent: "curl/8.5.0" }));
});

test("a site stays gated for six hours, and longer while the crowd is still there", () => {
  const state = { "videos.flisk.si": at("03:00") };
  const open = (o) => Object.keys(decide({ state, ...o }).next).length === 1;
  assert.equal(open({ now: at("08:59"), challenged: {} }), true);
  assert.equal(open({ now: at("09:00"), challenged: {} }), false);
  assert.equal(open({ now: at("09:00"), challenged: { "videos.flisk.si": CALM } }), true);
  assert.equal(open({ now: at("09:00"), challenged: {}, suspects: [videos] }), true, "it still jumps");
  assert.equal(open({ now: at("09:00"), challenged: null }), true, "the checks could not be read");
  assert.equal(open({ now: at("03:15"), challenged: null, skip: ["videos.flisk.si"] }), false, "the owner took it out");
});
test("a site that is gated already keeps the time it began", () => {
  const d = decide({ suspects: [videos], state: { "videos.flisk.si": at("03:00") }, now: at("04:00") });
  assert.deepEqual([d.next["videos.flisk.si"], d.opened], [at("03:00"), []]);
});
test("more sites at once than the limit wait for a person", () => {
  const suspects = Array.from({ length: MAX_HOSTS + 1 }, (_, i) => ({ ...videos, host: `s${i}.flisk.si` }));
  const d = decide({ suspects, now: at("03:00") });
  assert.deepEqual([d.opened.length, d.left.length], [MAX_HOSTS, 1]);
});
test("the state survives in the rule's description, which stays under Cloudflare's 500 characters", () => {
  const state = Object.fromEntries(Array.from({ length: MAX_HOSTS }, (_, i) => [`a-very-long-name-for-a-site-${i}.flisk.si`, at("03:15")]));
  const text = describe(state);
  assert.ok(text.startsWith(NAME) && text.length < 500);
  assert.deepEqual(gated(text), state);
  assert.deepEqual([gated(NAME), gated()], [{}, {}]);
});
test("the check meets page visits, and never Claude, APIs, files or our own tools", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0.0.0";
  for (const path of ["/", "/watch/x/y", "/search"]) assert.equal(meets({ path, userAgent: chrome }), true, path);
  for (const path of ["/mcp", "/mcp-lists/a.json", "/api/search", "/v1/x", "/badge/a", "/app.js", "/github/webhook", "/robots.txt", "/.well-known/x"]) assert.equal(meets({ path, userAgent: chrome }), false, path);
  assert.equal(meets({ path: "/", userAgent: "Claude-User" }), false);
  assert.equal(meets({ path: "/", userAgent: "flisk-safe-deploy" }), false);
  assert.equal(meets({ path: "/", userAgent: chrome, method: "POST" }), false);
});
test("a scraper with a real browser also loads files, which run no Worker and do not hide it (Dec 25, 18:10 UTC)", () => {
  const linux = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36";
  const rows = [["/watch", 1238, "none"], ["/watched.js", 1233, "hit"], ["/favicon.ico", 1068, "hit"], ["/icon.svg", 1031, "hit"], ["/favicon.ico", 375, "none"], ["/", 308, "none"]]
    .map(([path, count, cache]) => ({ path, count, cache, userAgent: linux, method: "GET" }));
  assert.deepEqual(pageVisits(rows), { ran: 1546, met: 1546, share: 1 });
  const claude = [["/mcp", 2184, "POST"], ["/", 4, "GET"]].map(([path, count, method]) => ({ path, count, method, cache: "none", userAgent: method === "GET" ? linux : "Claude-User" }));
  assert.ok(pageVisits(claude).share < 0.01);
  assert.equal(pageVisits([]).share, 0);
});
test("the rule names only its sites, exempts /mcp, fits Cloudflare's limit, and matches nothing with no site", () => {
  const text = expression(["videos.flisk.si"]);
  assert.match(text, /^\(http\.host in \{"videos\.flisk\.si"\}\) and /);
  for (const part of ['not cf.client.bot', '"/mcp"', 'not ip.src.asnum in {399358 36459}', 'not starts_with(http.request.uri.path, "/api/")']) assert.ok(text.includes(part), part);
  assert.ok(expression(Array.from({ length: MAX_HOSTS }, (_, i) => i ? `a-very-long-name-for-a-site-${i}.flisk.si` : "videos.flisk.si")).length < 4096);
  assert.match(expression([]), /gel-gate\.invalid/);
  assert.throws(() => expression(['x"} or true or http.host in {"y.z']), /not a host name/);
});
test("the videos home page and hand-picked films stay open while videos is gated, and other sites have no such pages", () => {
  assert.ok(expression(["videos.flisk.si"]).includes('(not (http.host eq "videos.flisk.si" and (http.request.uri.path in {"/"} or starts_with(http.request.uri.path, "/watch/vimeo/"))))'));
  assert.ok(!expression(["tools.flisk.si"]).includes("vimeo"));
});
test("the public issue shows a site only by the name it is given", () => {
  const text = body({ "secret.flisk.si": at("03:00") }, null, () => "a private site");
  assert.ok(!text.includes("secret.flisk.si") && text.includes("a private site") && text.includes("not read"));
});

// Counts of an invented day: 2,000 requests an hour is a normal day, and from 03:00 a scan of many sites adds `extra` an hour.
const day = (extra, share = 1) => {
  let used = 0, since = null, opened = false;
  const hours = [];
  for (let h = 0; h < 24; h++) {
    const now = new Date(Date.UTC(2026, 11, 25, h));
    if (h) {
      const lastHour = hours.at(-1);
      since = decideAll({ end: heading({ used, hours, lastHour, now }), lastHour, visits: 600 + (lastHour - 2000) * share, since, now });
      opened ||= since !== null;
    }
    const scan = h >= 3 && !since ? extra : 0;
    hours.push(2000 + scan);
    used += 2000 + scan;
  }
  return { used, opened };
};
test("a scan spread over many sites trips no single site, and the check on every site keeps the day under the limit", () => {
  const sites = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`w${i}`, 192]));
  assert.deepEqual(jumped(sites, Object.fromEntries(Object.keys(sites).map((s) => [s, Array(7).fill(400)]))), []);
  for (const extra of [3000, 5000, 7680]) {
    const d = day(extra);
    assert.ok(d.opened && d.used < 100_000, `${extra} an hour: ${d.used}`);
  }
});
test("a normal day, and a jump of connector calls, do not turn the check on for every site", () => {
  assert.deepEqual(day(0), { used: 48_000, opened: false });
  assert.equal(day(5000, 0).opened, false, "the check would not meet connector calls");
});
test("one busy hour, the first hour of a day, and a site that is gated already do not turn it on for every site", () => {
  const h = (o) => heading({ used: 10_000, hours: [2000, 2000, 2000], lastHour: 9000, now: at("04:00"), ...o });
  assert.equal(h(), 50_000);
  assert.equal(h({ hours: [], now: at("00:30") }), 10_000);
  assert.equal(h({ hours: [9000, 9000, 9000] }), 190_000);
  assert.equal(h({ hours: [9000, 9000, 9000], gatedVisits: 7000 }), 50_000);
});
test("the check on every site stays six hours, goes once the day is safe, and the owner can stop it", () => {
  const since = at("06:00");
  const still = (o) => decideAll({ end: 50_000, since, now: at("12:00"), ...o });
  assert.equal(still({ now: at("11:59") }), since);
  assert.equal(still(), null);
  assert.equal(still({ end: 90_000 }), since);
  assert.equal(still({ now: at("07:00"), off: true }), null);
});
test("the rule for every site covers all but sign-in and skipped sites, keeps the same exemptions, and survives in the description", () => {
  const text = expression([ALL], ["tools.flisk.si", 'x"} or true']);
  assert.ok(text.startsWith(`(not http.host in {${[...NEVER, "tools.flisk.si"].map((h) => `"${h}"`).join(" ")}}) and `));
  for (const part of ['"/mcp"', 'not starts_with(http.request.uri.path, "/api/")', '"/watch/vimeo/"']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("or true") && text.length < 4096);
  const state = { ...Object.fromEntries(Array.from({ length: MAX_HOSTS }, (_, i) => [`a-very-long-name-for-a-site-${i}.flisk.si`, at("03:15")])), [ALL]: at("06:00") };
  assert.ok(describe(state).length < 500);
  assert.deepEqual(gated(describe(state)), state);
  const issue = body({ [ALL]: at("06:00") }, { "a.flisk.si": 3, "b.flisk.si": 4 }, () => assert.fail("not a site to look up"));
  assert.match(issue, /\| every site \| 2026-12-25 06:00 UTC \| 7 \|/);
});

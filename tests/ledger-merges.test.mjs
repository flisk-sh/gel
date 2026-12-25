// What merged, how long it took, and whether it waited for its checks (docs/adr/0059).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger } from "../ledger/engine.mjs";
import { closed, lateChecks, waited } from "../ledger/merges.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { page } from "../ledger/page.mjs";
import { main } from "../ledger/tell.mjs";

const MIN = 60_000, T = (s) => Date.parse(`2026-12-25T${s}Z`), CHAT = "flisk-sh/chat";
const gone = (number, opened, at, merged = true, repo = CHAT) => ({ repo, number, opened: T(opened), closed: T(at), merged, public: true });
const tell = (l, at, ...pulls) => l.apply({ id: `closed ${at} ${pulls.length}`, type: "pulls.closed", at: T(at), pulls }, T(at));
const seen = (l, at, ...numbers) => l.apply({ id: `pulls ${at}`, type: "pulls.seen", at: T(at), pulls: numbers.map((number) => ({ repo: CHAT, number, verdict: "wait", why: "checks running", public: true })) }, T(at));
const state = (l, n) => l.get(`pull:${CHAT}#${n}`)?.state;

// 25 December: chat#1187 merged at 14:21, and the page called it open until the next merge run ended at 14:57.
test("a merged pull request leaves the page at the next look, and a merge run that looked before does not bring it back", () => {
  const l = new Ledger(nodeStore());
  seen(l, "14:12:00", 1187, 1199);
  tell(l, "14:23:00", gone(1187, "00:00:45", "14:21:34"));
  assert.deepEqual([state(l, 1187), state(l, 1199)], ["closed", "moving"], "what the search does not name stays open");
  seen(l, "14:40:00", 1187, 1199);
  assert.equal(state(l, 1187), "closed");
  seen(l, "15:30:00", 1187, 1199); // opened again
  assert.equal(state(l, 1187), "moving");
});

test("a merge run that ended after the merge, and told of it first, does not keep it on the page either", () => {
  const l = new Ledger(nodeStore());
  seen(l, "14:25:00", 1187);
  tell(l, "14:26:00", gone(1187, "00:00:45", "14:21:34"));
  assert.equal(state(l, 1187), "closed");
});

test("one that opened and merged between two merge runs counts, twice told is once, and a private one is refused", () => {
  const l = new Ledger(nodeStore());
  tell(l, "12:00:00", gone(1, "11:50:00", "11:55:00"), gone(2, "11:00:00", "11:30:00", false));
  tell(l, "12:05:00", gone(1, "11:50:00", "11:55:00"), gone(3, "11:40:00", "11:55:00"), gone(4, "11:00:00", "12:00:00", true, "flisk-sh/web"));
  assert.deepEqual(l.unread(T("12:05:00")).map((m) => m.number), [1, 3, 4]);
  assert.deepEqual(l.mergeTable(T("12:05:00")).map((m) => [m.repo, m.merged, m.middle / MIN]), [[CHAT, 2, 10], ["flisk-sh/web", 1, 60]]);
  assert.throws(() => l.apply({ id: "x", type: "pulls.closed", at: 1, pulls: [{ ...gone(9, "11:00:00", "11:30:00"), public: false }] }, T("12:06:00")), /not a public/);
});

test("the chat of a merged pull request is not woken for it", () => {
  const l = new Ledger(nodeStore(), { act: ["chat"] });
  l.apply({ id: "p", type: "pulls.seen", at: T("12:00:00"), pulls: [{ repo: CHAT, number: 7, verdict: "skip", why: "draft", public: true, chat: "0123456789ab", sign: T("12:00:00") }] }, T("12:00:00"));
  tell(l, "13:20:00", gone(7, "11:00:00", "13:10:00"));
  l.tick(T("14:00:00"));
  assert.deepEqual([l.get("chat:0123456789ab").state, l.commands("queued")], ["done", []]);
});

const check = (name, from, to, conclusion = "success", more = {}) => ({ id: 1, name, app: { slug: "github-actions" }, check_suite: { id: 1 }, started_at: `2026-12-25T${from}Z`, completed_at: to && `2026-12-25T${to}Z`, conclusion: to ? conclusion : null, ...more });
const late = (runs) => lateChecks({ runs, suites: [{ id: 1, created_at: "2026-12-25T12:00:00Z" }, { id: 2, created_at: "2026-12-25T12:10:01Z" }], merged: T("12:10:00"), required: new Set(["guards"]) });

test("a check that ended well before the merge is fine; one that ran, was in line or was red then is named, the required one first", () => {
  assert.deepEqual(late([check("test", "12:01:00", "12:09:00"), check("skipped", "12:01:00", "12:11:00", "skipped")]), []);
  assert.deepEqual(late([check("safari", "12:01:00", "12:12:00"), check("guards", "12:11:00", "12:12:00"), check("lint", "12:01:00", "12:02:00", "failure")]), [{ name: "guards", how: "running", required: true }, { name: "lint", how: "red", required: false }, { name: "safari", how: "running", required: false }]);
  // gel#651: somebody started a check again after the merge
  assert.deepEqual(late([check("test", "12:01:00", "12:09:00"), check("test", "12:30:00", "12:31:00", "failure", { id: 2 })]), []);
  // red first, then green on the second try
  assert.deepEqual(late([check("test", "12:01:00", "12:03:00", "failure"), check("test", "12:04:00", "12:09:00", "success", { id: 2 })]), []);
  // a job that runs because the pull request was closed
  assert.deepEqual(late([check("clean up", "12:10:05", "12:11:00", "success", { check_suite: { id: 2 } })]), []);
});

test("a look tells what closed, reads the checks of what is new, once, and the page shows it", async () => {
  const l = new Ledger(nodeStore()), now = T("12:20:00"), reads = [], out = [];
  const github = async (method, path) => {
    assert.equal(method, "GET");
    if (path.startsWith("search/")) { assert.match(decodeURIComponent(path), /is:public is:closed closed:>=2026-12-25T06:20:00Z/); return { items: [1, 2].map((n) => ({ repository_url: `https://api.github.com/repos/${CHAT}`, number: n, created_at: "2026-12-25T12:00:00Z", closed_at: "2026-12-25T12:10:00Z", pull_request: { merged_at: n === 1 ? "2026-12-25T12:10:00Z" : null } })) }; }
    if (path.includes("/workflows/")) return { workflow_runs: [] };
    reads.push(path);
    if (path.endsWith("pulls/1")) return { head: { sha: "a" }, base: { ref: "main" }, merged_at: "2026-12-25T12:10:00Z" };
    if (path.includes("check-runs")) return { total_count: 1, check_runs: [check("<b>safari", "12:01:00", null)] };
    if (path.includes("check-suites")) return { total_count: 1, check_suites: [{ id: 1, created_at: "2026-12-25T12:00:00Z" }] };
    return [{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "guards" }] } }];
  };
  const ledger = async (path, { events }) => {
    if (path !== "events") return { commands: [] };
    for (const e of events) l.apply(e, now);
    return { taken: events.length, refused: [], ...(events.some((e) => e.type === "pulls.closed") ? { unread: l.unread(now) } : {}) };
  };
  for (let i = 0; i < 2; i++) await main({ event: {}, github, ledger, searches: true, say: (x) => out.push(x), now });
  assert.equal(reads.length, 4, "the second look reads nothing again");
  assert.deepEqual(out.filter((x) => x.startsWith("fail")), []);
  const html = page(l, now);
  assert.match(html, /<td>flisk-sh\/chat<\/td><td>1<\/td><td>10 min<\/td><td>1: <a href="https:\/\/github.com\/flisk-sh\/chat\/pull\/1">#1<\/a> \(&#60;b&#62;safari running\)<\/td>/);
});

test("a required check on the second page counts, and when a page is missing nothing is said about that pull request", async () => {
  const runs = Array.from({ length: 101 }, (_, i) => check(i < 100 ? `job ${i}` : "guards", "12:01:00", "12:02:00", i < 100 ? "success" : "failure"));
  const github = (broken) => async (_, path) => {
    const page = Number(path.match(/[?&]page=(\d+)/)?.[1]);
    if (path.includes("/pulls/")) return { head: { sha: "a" }, base: { ref: "main" }, merged_at: "2026-12-25T12:10:00Z" };
    if (path.includes("/rules/")) return [{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "guards" }] } }];
    if (path.includes("check-suites")) return { total_count: 1, check_suites: [{ id: 1, created_at: "2026-12-25T12:00:00Z" }] };
    if (broken && page === 2) throw new Error("GitHub answered 502");
    return { total_count: 101, check_runs: runs.slice((page - 1) * 100, page * 100) };
  };
  const read = async (broken) => (await waited([{ repo: CHAT, number: 1 }], github(broken), { now: 1 })).merges;
  assert.deepEqual(await read(false), [{ repo: CHAT, number: 1, late: [{ name: "guards", how: "red", required: true }] }]);
  assert.deepEqual(await read(true), []);
});

test("the ledger can't make the job read something that GitHub's search did not name", async () => {
  const paths = [];
  const github = async (_, path) => { paths.push(path); return path.startsWith("search/") ? { items: [{ repository_url: `https://api.github.com/repos/${CHAT}`, number: 1, created_at: "2026-12-25T12:00:00Z", closed_at: "2026-12-25T12:10:00Z", pull_request: { merged_at: "2026-12-25T12:10:00Z" } }] } : { workflow_runs: [] }; };
  await main({ event: {}, github, ledger: async (p) => (p === "events" ? { taken: 1, refused: [], unread: [{ repo: "../../user", number: 1 }] } : { commands: [] }), searches: true, say: () => {}, now: T("12:20:00") });
  assert.ok(paths.length > 1 && !paths.some((p) => p.includes("user")));
});

test("a pull request whose checks can't be read is left for the next look, and is not called fine", async () => {
  const said = [], e = await waited([{ repo: CHAT, number: 1 }], async () => { throw new Error("GitHub answered 502"); }, { now: 1, say: (x) => said.push(x) });
  assert.deepEqual([e.merges, said.length], [[], 1]);
  const l = new Ledger(nodeStore());
  tell(l, "12:00:00", gone(1, "11:50:00", "11:55:00"));
  assert.match(page(l, T("12:00:00")), /<td>0, 1 not read<\/td>/);
  assert.equal(await closed(async () => ({ items: [] }), 1), null);
});

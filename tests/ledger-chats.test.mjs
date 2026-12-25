// Claude chats that stop (docs/adr/0054): one that stalls, and all of them at the usage limit. The ledger sees a chat through its open pull request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger } from "../ledger/engine.mjs";
import { nodeStore } from "../ledger/node-store.mjs";
import { nowState, page } from "../ledger/page.mjs";
import { carryOut } from "../ledger/hands.mjs";
import { chatOf, waitsFor } from "../ledger/chats.mjs";

const MIN = 60_000, T = (s) => Date.parse(`2026-12-25T${s}Z`);
const id = (n) => String(n).padStart(12, "0");
const DRAFT = ["skip", "draft"], RED = ["skip", "checks failed: verify"], GREEN = ["wait", "checks running"];
const pull = (chat, sign, [verdict, why] = DRAFT, more = {}) => ({ repo: "flisk-sh/chat", number: 1000 + chat, verdict, why, public: true, chat: id(chat), sign, ...more });
/** Runs the clock minute by minute. at: what GitHub shows at that time; looks: when the merge job has just looked. Returns what each wake would be. */
function play(l, from, to, at, looks = (m) => m % 15 === 0) {
  const woke = [];
  for (let t = from, m = 0; t <= to; t += MIN, m++) {
    if (looks(m)) { const pulls = at(t); if (pulls) l.apply({ id: `pulls ${t}`, type: "pulls.seen", at: t, pulls }, t); }
    l.tick(t);
    for (const c of l.take(t)) { woke.push({ t, pr: c.args.pr, action: c.action }); l.report(t, { key: c.key, state: "done" }); }
  }
  return woke;
}
const acting = () => new Ledger(nodeStore(), { act: ["chat", "limit"] });
const limits = (l) => l.where("kind = 'limit'");

test("a single chat that leaves its pull request red is woken on that pull request once, then it is for the owner", () => {
  const l = acting();
  const woke = play(l, T("12:00"), T("16:30"), (t) => [pull(1, T("12:00"), RED), pull(2, t, RED)]);
  assert.deepEqual(woke, [{ t: T("13:30"), pr: 1001, action: "wake" }]);
  assert.match(l.inbox()[0].title, /Claude chat of flisk-sh\/chat#1001: chat stalled/);
  assert.deepEqual(limits(l), []);
  l.apply({ id: "alive", type: "pulls.seen", at: T("16:31"), pulls: [pull(1, T("16:31"), RED)] }, T("16:31"));
  assert.deepEqual([l.get(`chat:${id(1)}`).cause, l.inbox()], [null, []]);
});

test("a chat whose pull request waits for the merge job, or that said what it waits for, is left alone", () => {
  const l = acting(), until = T("20:00");
  const at = () => [pull(1, T("12:00"), GREEN), pull(2, T("12:00"), DRAFT, { waits: { what: "the owner" } }), pull(3, T("12:00"), DRAFT, { waits: { what: "the release", until } })];
  assert.deepEqual(play(l, T("12:00"), T("19:59"), at), []);
  assert.deepEqual(l.inbox().map((i) => i.title), ["flisk-sh/chat#1002: draft"]);
  assert.deepEqual(play(l, T("20:00"), T("20:05"), at), [{ t: T("20:00"), pr: 1003, action: "wake" }]);
});

// What GitHub showed of the real stop on 2026-12-25. Four drafts of three chats were open. The times are of their last push or, where only that is
// known, of when they were opened. The limit stopped work at 00:48 and came back at 03:10.
test("the stop of 25 December, as GitHub showed it: one suspicion, no chat woken, and it is over with the first push", () => {
  const l = acting();
  const at = (t) => {
    const back = t >= T("03:23:21");
    return [pull(1, back ? T("03:23:21") : T("00:46:51")), pull(2, T("00:46:00")), ...(t < T("03:14") ? [pull(4, T("00:46:00"), DRAFT, { chat: id(2) })] : []), ...(t < T("03:26") ? [pull(3, T("00:41:00"))] : [])];
  };
  assert.deepEqual(play(l, T("00:50"), T("03:20"), at), []);
  assert.equal(limits(l).length, 1);
  assert.equal(limits(l)[0].state, "suspected");
  // 90 minutes after the ledger first saw them, which here is 00:50. 50 minutes before the limit came back.
  assert.equal(limits(l)[0].since, T("02:20"));
  assert.deepEqual(play(l, T("03:21"), T("03:40"), at), []);
  assert.equal(limits(l)[0].state, "done");
  assert.deepEqual(l.inbox(), []);
});

// When each of seventeen chats was cut off, and when Claude woke it again: read from Claude's own wake-ups of that night. On GitHub most of these had no
// open pull request, so this test is about the rules and not about what could be seen. A chat that was started again during the limit was cut off
// before it could push anything, so the last sign of all of them is from before 00:48:24.
const NIGHT = [["00:48:24", "03:13:46"], ["00:48:28", "03:13:46"], ["00:48:37", "03:14:47"], ["00:49:06", "03:14:52"], ["00:49:24", "03:13:36"], ["00:49:42", "03:10:47"], ["00:49:42", "03:11:33"], ["00:49:51", "03:12:12"], ["00:53:44", "03:12:04"], ["00:55:24", "03:11:09"], ["00:55:36", "03:15:12"], ["01:05:32", "03:14:27"], ["01:08:27", "03:11:33"], ["01:16:35", "03:13:38"], ["01:17:25", "03:10:33"], ["01:27:34", "03:13:56"], ["02:52:35", "03:10:24"]].map((x) => x.map(T));
const night = (lost) => (t) => NIGHT.map(([cut, back], i) => pull(i, i !== lost && t >= back ? Math.max(back, t - 10 * MIN) : Math.min(cut, T("00:48:24"), t)));

test("seventeen chats cut off by the limit: none is woken during it, and none after it, because Claude wakes them itself", () => {
  const l = acting();
  assert.deepEqual(play(l, T("00:45"), T("06:00"), night()), []);
  assert.deepEqual(limits(l).map((r) => r.state), ["done"]);
});

test("one of the seventeen does not come back: only that one is woken, soon after the others work again", () => {
  const l = acting(), woke = play(l, T("00:45"), T("04:00"), night(4));
  assert.deepEqual([...new Set(woke.map((w) => w.pr))], [1004]);
  assert.ok(woke[0].t > T("03:30") && woke[0].t < T("03:50"), new Date(woke[0].t).toISOString());
});

test("nobody comes back within the time a limit can last: one chat is tried, and then the owner is told once", () => {
  const l = acting(), woke = play(l, T("00:50"), T("09:00"), () => [pull(1, T("00:40")), pull(2, T("00:45")), pull(3, T("00:49"))]);
  assert.deepEqual(woke, [{ t: T("06:09"), pr: 1001, action: "wake" }]);
  assert.deepEqual(l.inbox().map((i) => i.title), ["Usage limit? 3 chats are silent: still silent after the limit, and the repair did not help"]);
});

test("the page gives each piece of work one of three states", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  const at = (t) => [pull(1, t, RED), pull(2, T("12:00"), RED), pull(3, T("12:00"), DRAFT, { waits: { what: "the owner" } }), { ...pull(4, 0, RED), chat: undefined }, pull(5, T("12:00"), GREEN)];
  play(l, T("12:00"), T("13:00"), at);
  const now = (n) => nowState(l.get(`pull:flisk-sh/chat#100${n}`), l);
  assert.deepEqual([1, 2, 3, 4, 5].map(now), ["moving", "moving", "waits for the owner", "stalled", "moving"]);
  play(l, T("13:01"), T("13:45"), at);
  assert.deepEqual([1, 2, 3, 4, 5].map(now), ["moving", "stalled", "waits for the owner", "stalled", "moving"]);
  assert.match(page(l, T("13:45")), /<h1>2 of 5 pieces of work are stalled<\/h1>\n<p>2 are moving, 1 waits? for the owner, 2 are stalled with nobody on it\./);
});

test("without `chat` in ACT it only writes down what it would do", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  assert.deepEqual(play(l, T("12:00"), T("16:00"), () => [pull(1, T("12:00"), RED)]), []);
  assert.deepEqual(l.audit(`chat:${id(1)}`).map((a) => a.what).filter((w) => /report/.test(w)), ["report only: chat stalled, would wake"]);
});

test("a pull request that could not be read does not end its chat, or give it more time", () => {
  const l = acting();
  const woke = play(l, T("12:00"), T("13:40"), (t) => [t === T("13:15") ? { ...pull(1, 0, RED), chat: undefined, sign: undefined, unread: true } : pull(1, T("12:00"), RED)]);
  assert.deepEqual(woke.map((w) => w.t), [T("13:30")]);
});

test("the chat is known by a hash of its link, its signs are its author's alone, and its line is read", async () => {
  const text = (line) => `_Requested, [project thread](https://claude.ai/code/project/chan_x?thread=cmsg_abc)_\r\n\r\n${line}\r\n\r\nhttps://claude.ai/code/session_1`;
  const github = (body, committer = "agent", { fork, login = "agent" } = {}) => async (_, path) => {
    if (path.includes("/comments")) return [{ user: { login: "agent" }, created_at: "2026-12-25T02:00:00Z" }, { user: { login: "some[bot]" }, created_at: "2026-12-25T09:00:00Z" }];
    if (path.includes("/commits/")) return { author: committer && { login: committer }, commit: { committer: { date: "2026-12-25T03:00:00Z" } } };
    return { body, user: { login }, created_at: "2026-12-25T01:00:00Z", updated_at: "2026-12-25T09:00:00Z", head: { sha: "a", repo: { full_name: fork ? "stranger/chat" : "flisk-sh/chat" } }, base: { repo: { full_name: "flisk-sh/chat" } } };
  };
  const pr = { repo: "flisk-sh/chat", number: 1 };
  const a = await chatOf(pr, github(text("Waits for: the release, until 2026-12-26T09:00Z"))), b = await chatOf(pr, github(text("Waits for: the owner"), "flisk-gel[bot]"));
  assert.match(a.chat, /^[0-9a-f]{12}$/);
  assert.deepEqual(a, { chat: b.chat, sign: T("03:00"), waits: { what: "the release", until: Date.parse("2026-12-26T09:00Z") } });
  assert.deepEqual([b.sign, b.waits], [T("02:00"), { what: "the owner" }]);
  assert.equal((await chatOf(pr, github(text(""), null))).sign, T("03:00")); // a name that belongs to no account
  assert.deepEqual(await chatOf(pr, github("no link here")), {});
  assert.deepEqual(await chatOf(pr, github(text("Waits for: the owner"), "agent", { fork: true })), {}, "a stranger can't put a pull request on the owner's list, or in a chat");
  assert.deepEqual(await chatOf(pr, github(text("Waits for: the owner"), "agent", { login: "dependabot[bot]" })), {}, "its text is copied from others");
  assert.deepEqual(await chatOf(pr, github("Waits for: the owner, to pick a name")), { waits: { what: "the owner, to pick a name" } });
});

test("the line is read as people write it, and not from an example, a hidden comment or a sentence", () => {
  const what = "the owner, to say if mail is switched on";
  for (const l of [`Waits for: ${what}`, `**Waits for:** ${what}`, `**Waits for: ${what}**`, `- Waits for: ${what}`, `waits for: ${what}  `]) assert.deepEqual(waitsFor(`Text\r\n\r\n${l}\r\nmore`), { what, until: undefined }, l);
  assert.equal(waitsFor(`<!-- a -->\n<!--\nb\n-->\n\`\`\`\nWaits for: c\n\`\`\`\nWaits for: ${what}`).what, what, "after both");
  for (const l of ["```\nWaits for: the owner\n```", "<!-- \nWaits for: the owner\n-->", "<!-- never closed\nWaits for: the owner", "It says `Waits for: the owner`.", "It stays a draft until the owner says yes.", "Waits for: ", "> Waits for: the owner"]) assert.deepEqual(waitsFor(l), {}, l);
});

// chat#1187 and chat#1193 on 25 December, one chat. The first was finished at 03:52 and stayed a draft on purpose, until the owner decides. The
// second was opened at 10:25 and merged at 12:19. The signs are the pushes, and the time each was opened.
const PUSHED = { 1187: ["00:00:45", "00:46:51", "03:23:21", "03:25:07", "03:52:12"], 1193: ["10:25:52", "11:53:56", "12:13:24", "12:15:15"] };
const showed = (line) => (t) => {
  const last = (n) => Math.max(...PUSHED[n].map(T).filter((x) => x <= t));
  const seen = (n, more) => ({ ...pull(1, last(n)), number: n, ...more });
  return [seen(1187, line && t >= T("03:52:12") ? { waits: { what: line } } : {}), ...(t >= T("10:25:52") && t < T("12:19:53") ? [seen(1193, t >= T("12:16:46") ? { why: "checks running", verdict: "wait" } : {})] : [])];
};
const states = (line, times) => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] }), out = [];
  let from = T("03:00");
  for (const to of times.map(T)) { play(l, from, to, showed(line)); from = to + MIN; out.push(nowState(l.get("pull:flisk-sh/chat#1187"), l)); }
  return { l, out };
};

test("chat#1187 as it was, without the line: stalled, and its chat's work on chat#1193 does not hide that", () => {
  const { l, out } = states(null, ["05:00", "05:30", "10:45", "12:15", "13:46"]);
  assert.deepEqual(out, ["moving", "stalled", "stalled", "stalled", "stalled"]);
  assert.equal(l.get("pull:flisk-sh/chat#1187").cause, "draft left behind");
  assert.equal(l.audit("pull:flisk-sh/chat#1187").filter((a) => /report only/.test(a.what)).length, 1);
  // a push there is a sign of life there
  l.apply({ id: "push", type: "pulls.seen", at: T("13:50"), pulls: [{ ...pull(1, T("13:49")), number: 1187 }] }, T("13:50"));
  assert.equal(nowState(l.get("pull:flisk-sh/chat#1187"), l), "moving");
});

test("chat#1187 with the line: it waits for the owner all day, on their list with what they have to say", () => {
  const { l, out } = states("the owner, to say if mail is switched on", ["05:00", "05:30", "10:45", "12:15", "13:46"]);
  assert.deepEqual(out, Array(5).fill("waits for the owner"));
  assert.deepEqual(l.inbox().map((i) => i.title), ["flisk-sh/chat#1187: the owner, to say if mail is switched on"]);
  assert.match(page(l, T("13:46")), /<td>the owner, to say if mail is switched on<\/td>/);
});

test("a chat that works on one pull request has three hours before the other counts as left alone, and the usage limit does not count", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] }), state = () => nowState(l.get("pull:flisk-sh/chat#1001"), l);
  const at = (t) => [pull(1, T("12:00"), RED), { ...pull(1, t), number: 1500 }];
  play(l, T("12:00"), T("14:59"), at); assert.equal(state(), "moving");
  play(l, T("15:00"), T("15:01"), at); assert.equal(state(), "stalled");
  const n = new Ledger(nodeStore(), { act: ["timer", "run"] });
  play(n, T("00:50"), T("05:00"), () => [1, 2, 3].map((c) => pull(c, T("00:45"))));
  assert.deepEqual(n.where("cause = 'draft left behind'"), []);
});

test("a far date in the line makes a pull request quiet for a week at most", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run"] });
  play(l, T("12:00"), T("12:01"), () => [pull(1, T("12:00"), DRAFT, { waits: { what: "the release", until: Date.parse("2099-01-01T00:00Z") } })]);
  for (const id of ["pull:flisk-sh/chat#1001", `chat:${l.get("pull:flisk-sh/chat#1001").data.chat}`]) assert.equal(l.get(id).deadline, T("12:00") + 7 * 24 * 60 * MIN);
});

test("a chat is woken only where the owner allowed it, and never twice for the same stall, also not days later", () => {
  const l = new Ledger(nodeStore(), { act: ["timer", "run", "chat"], wakeIn: ["flisk-sh/gel", "flisk-sh/chat"] });
  const at = () => [pull(1, T("12:00"), RED), pull(2, T("12:00"), RED, { repo: "flisk-sh/web" })];
  assert.deepEqual(play(l, T("12:00"), T("12:00") + 60 * 60 * MIN, at), [{ t: T("13:30"), pr: 1001, action: "wake" }]);
  assert.ok(l.audit(`chat:${id(2)}`).some((a) => a.what === "report only: chat stalled, would wake"));
});

test("ten chats are woken in one day at most, and the inbox says why the others were not", () => {
  const l = acting(), cut = (i) => T("12:00") + i * MIN; // one more chat always works, so this is not the usage limit
  const woke = play(l, T("12:00"), T("14:30"), (t) => [pull(99, t, RED), ...Array.from({ length: 12 }, (_, i) => pull(i, Math.min(cut(i), t), RED))]);
  assert.equal(woke.length, 10);
  assert.equal(l.inbox().filter((i) => /10 chats were woken today already/.test(i.title)).length, 2);
});

test("just before the comment everything is read again: it is written only when the chat still owes a step", async () => {
  const wake = async (over = {}, more = {}) => {
    const said = [], args = { repo: "flisk-sh/chat", pr: 1, text: "Go on.", sign: T("12:00"), thread: "chat:x" };
    const pr = { state: "open", body: "https://claude.ai/code/session_1", user: { login: "agent" }, created_at: "2026-12-25T11:00:00Z", updated_at: "2026-12-25T12:00:00Z", head: { sha: "a", repo: { full_name: "flisk-sh/chat" } }, base: { repo: { full_name: "flisk-sh/chat" } }, ...over };
    const github = async (method, path) => { assert.equal(method, "GET"); return path.includes("/comments") ? more.comments ?? [] : path.includes("/commits/") ? { author: { login: "agent" }, commit: { committer: { date: more.pushed ?? "2026-12-25T12:00:00Z" } } } : pr; };
    const speak = more.mute ? null : async (method, path, body) => { said.push(`${method} ${path} ${body.body.split("\n")[0]}`); };
    const { state, result } = await carryOut({ action: "wake", args }, github, { speak, now: T("13:30") });
    return { state, result, said };
  };
  assert.deepEqual((await wake()).said, ["POST repos/flisk-sh/chat/issues/1/comments Go on."]);
  const waits = (line) => ({ body: `https://claude.ai/code/session_1\nWaits for: ${line}` });
  for (const [over, more] of [[{ state: "closed" }], [waits("the owner, to say yes")], [waits("the release, until 2026-12-25T18:00Z")], [{}, { pushed: "2026-12-25T13:29:00Z" }], [{}, { comments: [{ user: { login: "agent" }, created_at: "2026-12-25T13:20:00Z" }] }]]) {
    const w = await wake(over, more);
    assert.deepEqual([w.state, w.said], ["not needed", []], w.result);
  }
  assert.equal((await wake(waits("the release, until 2026-12-25T13:00Z"))).said.length, 1, "what it waited for did not come");
  for (const [over, more] of [[{ head: { sha: "a", repo: { full_name: "stranger/chat" } } }], [{}, { mute: true }]]) assert.deepEqual([(await wake(over, more)).state, (await wake(over, more)).said], ["failed", []]);
});

test("a wake that turned out not to be needed leaves no trouble behind", () => {
  const l = acting();
  l.apply({ id: "a", type: "pulls.seen", at: T("12:00"), pulls: [pull(1, T("12:00"), RED)] }, T("12:00"));
  l.tick(T("13:30"));
  const [c] = l.take(T("13:30"));
  assert.equal(c.args.sign, T("12:00"));
  l.report(T("13:31"), { key: c.key, state: "not needed", result: "its chat was there since" });
  l.tick(T("14:30"));
  assert.deepEqual([l.get(`chat:${id(1)}`).cause, l.inbox()], [null, []]);
});

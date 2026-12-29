import { test } from "node:test";
import assert from "node:assert/strict";
import { missingChecks, pickRuleset, withChecks, watchOne, title, culprit, extraBypass, WATCH } from "../lib/ruleset-watch.mjs";

const rule = (...ctx) => ({ type: "required_status_checks", parameters: { do_not_enforce_on_create: true, strict_required_status_checks_policy: false, required_status_checks: ctx.map((context) => ({ context })) } });
const GEL = ["gel / GEL guards", "selftest"];
const ruleset = (rules) => ({ id: 7, name: "GEL required", target: "branch", enforcement: "active", conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } }, rules, bypass_actors: [{ actor_type: "DeployKey", actor_id: null, bypass_mode: "always" }] });

test("missingChecks names what no rule requires", () => {
  assert.deepEqual(missingChecks([], GEL), GEL);
  assert.deepEqual(missingChecks([rule("selftest")], GEL), ["gel / GEL guards"]);
  assert.deepEqual(missingChecks([rule(...GEL)], GEL), []);
  assert.deepEqual(missingChecks([{ type: "deletion" }, rule("gel / GEL guards"), rule("selftest")], GEL), []);
});

test("withChecks only adds: nothing else in the ruleset changes", () => {
  const before = ruleset([{ type: "deletion" }, rule("selftest")]);
  const copy = JSON.stringify(before);
  const body = withChecks(before, ["gel / GEL guards"]);
  assert.equal(JSON.stringify(before), copy, "the input is not touched");
  assert.deepEqual(body.rules[0], { type: "deletion" });
  assert.deepEqual(body.rules[1].parameters.required_status_checks.map((c) => c.context), ["selftest", "gel / GEL guards"]);
  assert.deepEqual(body.bypass_actors, before.bypass_actors);
  assert.equal(withChecks(ruleset([]), GEL).rules[0].parameters.required_status_checks.length, 2);
  assert.equal(withChecks({ ...ruleset([]), enforcement: "disabled" }, GEL).enforcement, "active");
});

test("pickRuleset prefers one that already requires checks, else the GEL one, else none", () => {
  const other = { ...ruleset([{ type: "deletion" }]), id: 1, name: "other" };
  const gel = { ...ruleset([]), id: 2 };
  assert.equal(pickRuleset([other, gel]).id, 2);
  assert.equal(pickRuleset([other, { ...ruleset([rule("x")]), id: 3, name: "mine" }]).id, 3);
  assert.equal(pickRuleset([other]), null);
  assert.equal(pickRuleset([{ ...gel, target: "tag" }]), null);
});

function harness({ rules, rulesets = [ruleset([])], admin = true, putWorks = true }) {
  const log = { puts: [], raised: [], closed: [] };
  let current = rules;
  return {
    log,
    deps: {
      repo: "gel", checks: GEL,
      read: () => { if (current instanceof Error) throw current; return current; },
      rulesets: admin ? () => rulesets : null,
      put: (id, body) => { if (putWorks === "throw") throw new Error("HTTP 403"); log.puts.push([id, body]); if (putWorks) current = body.rules; },
      raise: (t, b) => log.raised.push([t, b]),
      close: (t, why) => log.closed.push([t, why]),
    },
  };
}

test("all checks required: nothing is changed, an open alarm is closed", () => {
  const h = harness({ rules: [rule(...GEL)] });
  assert.equal(watchOne(h.deps), "ok");
  assert.equal(h.log.puts.length, 0);
  assert.equal(h.log.raised.length, 0);
  assert.equal(h.log.closed.length, 1);
});

test("checks missing and an admin token: they are put back and recorded", () => {
  const h = harness({ rules: [] });
  assert.equal(watchOne(h.deps), "restored");
  assert.equal(h.log.puts.length, 1);
  assert.match(h.log.raised[0][1], /Put back automatically/);
  assert.equal(h.log.closed.length, 1);
});

test("checks missing and no admin token: one alarm that names the repo and the checks, nothing written", () => {
  const h = harness({ rules: [], admin: false });
  assert.equal(watchOne(h.deps), "alarm");
  assert.equal(h.log.puts.length, 0);
  assert.equal(h.log.raised[0][0], title("gel"));
  assert.match(h.log.raised[0][1], /flisk-sh\/gel/);
  assert.match(h.log.raised[0][1], /gel \/ GEL guards/);
  assert.match(h.log.raised[0][1], /selftest/);
  assert.equal(h.log.closed.length, 0);
});

test("a token that cannot save, or a save that does not take, ends in an alarm", () => {
  for (const putWorks of ["throw", false]) {
    const h = harness({ rules: [], putWorks });
    assert.equal(watchOne(h.deps), "alarm");
    assert.equal(h.log.raised.length, 1);
    assert.equal(h.log.closed.length, 0);
  }
  const none = harness({ rules: [], rulesets: [] });
  assert.equal(watchOne(none.deps), "alarm");
  assert.match(none.log.raised[0][1], /No branch ruleset/);
});

test("rules that cannot be read are an alarm, never 'fine'", () => {
  const h = harness({ rules: new Error("HTTP 404") });
  assert.equal(watchOne(h.deps), "alarm");
  assert.match(h.log.raised[0][1], /could not be read/);
});

test("a dry run writes nothing", () => {
  const h = harness({ rules: [] });
  assert.equal(watchOne({ ...h.deps, apply: false }), "alarm");
  assert.equal(h.log.puts.length, 0);
});

test("awesome-claude-skills (tools.flisk.si) requires its build checks, so auto-merge cannot land a red Web or Worker bundle", async () => {
  const { WATCH } = await import("../lib/ruleset-watch.mjs");
  const ft = WATCH.find((w) => w.repo === "awesome-claude-skills");
  assert.deepEqual(ft?.checks, ["gel / GEL guards", "Web", "Worker bundle"]);
});

test("culprit names who saved the version that dropped the checks, and nobody when none did", () => {
  const states = { 3: { rules: [] }, 2: { rules: [] }, 1: { rules: [rule(...GEL)] } };
  const history = [3, 2, 1].map((v) => ({ version_id: v, actor: { type: "User", id: 9 }, updated_at: `t${v}` }));
  const version = (v) => ({ state: states[v] });
  assert.equal(culprit(history, GEL, version), "User 9 saved the version without them at t2.");
  assert.equal(culprit(history.slice(2), GEL, version), "");
});

test("a pinned check comes back with the app it must come from (secrets: rotator)", () => {
  const before = ruleset([{ type: "deletion" }, rule("other")]);
  const body = withChecks(before, ["rotator"], { rotator: 15368 });
  assert.deepEqual(body.rules[1].parameters.required_status_checks, [{ context: "other" }, { context: "rotator", integration_id: 15368 }]);
  assert.deepEqual(withChecks(ruleset([]), ["rotator"], { rotator: 15368 }).rules[0].parameters.required_status_checks, [{ context: "rotator", integration_id: 15368 }]);
  assert.deepEqual(withChecks(ruleset([]), ["x"]).rules[0].parameters.required_status_checks, [{ context: "x" }]);
});

test("watchOne passes the pins to the saved ruleset", () => {
  const h = harness({ rules: [] });
  assert.equal(watchOne({ ...h.deps, repo: "secrets", checks: ["rotator"], pins: { rotator: 15368 } }), "restored");
  assert.deepEqual(h.log.puts[0][1].rules[0].parameters.required_status_checks, [{ context: "rotator", integration_id: 15368 }]);
});

const chat = WATCH.find((w) => w.repo === "chat");
const key = { actor_type: "DeployKey", actor_id: null, bypass_mode: "always" };
const admins = [{ actor_type: "OrganizationAdmin", actor_id: null, bypass_mode: "always" }, { actor_type: "RepositoryRole", actor_id: 5, bypass_mode: "always" }];

// chat's ruleset as GitHub keeps it: put() saves, read() and rulesets() see what was saved
function chatHarness({ checks = ["gel / GEL guards"], actors = [admins[0], key, admins[1]], saves = true, ...more } = {}) {
  const log = { puts: [], raised: [], closed: [] };
  let now = { ...ruleset([rule(...checks)]), bypass_actors: actors };
  const deps = {
    ...chat, read: () => now.rules, rulesets: () => [now],
    put: (id, body) => { log.puts.push(body); if (saves) now = { id, ...body }; },
    raise: (t, b) => log.raised.push([t, b]), close: (t, why) => log.closed.push([t, why]), ...more,
  };
  return { log, deps, now: () => now };
}

test("chat requires test, from GitHub Actions, and only deploy keys may skip it: one save brings it there, the next run changes nothing", () => {
  const h = chatHarness();
  assert.equal(watchOne(h.deps), "restored");
  assert.deepEqual(h.now().rules[0].parameters.required_status_checks, [{ context: "gel / GEL guards" }, { context: "test", integration_id: 15368 }, { context: "CI passed", integration_id: 15368 }]);
  assert.deepEqual(h.now().bypass_actors, [key]);
  assert.match(h.log.raised[0][1], /Taken off its bypass list: OrganizationAdmin, Repository admin\. Nothing else/);
  assert.equal(watchOne(h.deps), "ok");
  assert.equal(h.log.puts.length, 1);
});

test("an admin put back on the bypass list is taken off, and nothing else changes", () => {
  const h = chatHarness({ checks: chat.checks });
  const before = h.now();
  assert.equal(watchOne(h.deps), "restored");
  assert.deepEqual(h.log.puts, [{ name: before.name, target: "branch", enforcement: "active", conditions: before.conditions, rules: before.rules, bypass_actors: [key] }]);
  assert.match(h.log.raised[0][1], /OrganizationAdmin, Repository admin/);
  assert.equal(h.log.closed.length, 2);
});

test("a bypass list that cannot be saved, read or changed (dry run) is an alarm; without an admin token it is not looked at", () => {
  for (const more of [{ saves: false }, { put: () => { throw new Error("HTTP 403"); } }, { rulesets: () => { throw new Error("HTTP 404"); } }, { rulesets: () => [ruleset([rule(...chat.checks)])].map(({ bypass_actors, ...r }) => r) }, { apply: false }]) {
    const h = chatHarness({ checks: chat.checks, ...more });
    assert.equal(watchOne(h.deps), "alarm");
    assert.equal(h.log.raised.length, 1);
    if (more.apply === false) assert.equal(h.log.puts.length, 0);
  }
  assert.equal(watchOne(chatHarness({ checks: chat.checks, rulesets: null }).deps), "ok");
});

test("a repository without `bypass` keeps its bypass list as it is", () => {
  assert.deepEqual(extraBypass({ bypass_actors: admins }, undefined), []);
  assert.deepEqual(withChecks({ ...ruleset([]), bypass_actors: admins }, GEL).bypass_actors, admins);
});

test("a repository with no ruleset gets one that requires its checks and lets nobody skip it; the next run changes nothing", () => {
  const code = WATCH.find((w) => w.repo === "code");
  let now = [];
  const log = { made: [], raised: [], closed: [] };
  const deps = {
    ...code, read: () => now.flatMap((r) => r.rules), rulesets: () => now, put: () => assert.fail("nothing to change"),
    create: (body) => { log.made.push(body); now = [{ id: 9, ...body }]; },
    raise: (t, b) => log.raised.push([t, b]), close: (t, why) => log.closed.push([t, why]),
  };
  assert.equal(watchOne({ ...deps, apply: false }), "alarm");
  assert.equal(log.made.length, 0, "a dry run makes nothing");
  assert.equal(watchOne(deps), "restored");
  assert.deepEqual(log.made[0].rules[0].parameters.required_status_checks, [{ context: "CI passed", integration_id: 15368 }]);
  assert.deepEqual(log.made[0].bypass_actors, []);
  assert.deepEqual([log.made[0].target, log.made[0].enforcement], ["branch", "active"]);
  assert.match(log.raised.at(-1)[1], /one was made that requires them/);
  assert.equal(watchOne(deps), "ok");
  assert.equal(log.made.length, 1);
});

test("a ruleset that is made but does not take ends in an alarm", () => {
  const h = harness({ rules: [], rulesets: [] });
  assert.equal(watchOne({ ...h.deps, create: () => {} }), "alarm");
  assert.match(h.log.raised[0][1], /still not required/);
});

// flisk-cli could not take a new GEL pin for three days and nobody was told (flisk-sh/flisk-cli#1295).
import { test } from "node:test";
import assert from "node:assert/strict";
import { heldAlarms } from "../lib/held.mjs";
import { planRepo } from "../lib/batch/plan.mjs";
import pin from "../lib/batch/pin.mjs";

const HOME = "flisk-sh/gel";
const title = (repo) => `GEL autofix stuck: pin in ${repo}`;
// issues: open alarms, title -> number. Answers like `gh issue`, and does what create and close do.
const fake = (issues) => {
  const calls = [];
  const gh = (args) => {
    calls.push(args.slice(0, 2).join(" "));
    if (args[1] === "list") return JSON.stringify([...issues].map(([t, number]) => ({ title: t, number, url: `u${number}` })));
    if (args[1] === "create") { issues.set(args[args.indexOf("--title") + 1], 9); return "u9\n"; }
    if (args[1] === "close") for (const [t, n] of issues) if (String(n) === args[2]) issues.delete(t);
    return "";
  };
  return { gh, calls };
};
const run = (issues, visited, privateTotal) => { const f = fake(issues), out = []; heldAlarms({ gh: f.gh, home: HOME, visited, privateTotal, log: (l) => out.push(l) }); return { ...f, out }; };
const held = [{ name: "pin", why: "own deploy" }];

test("a held repo opens one alarm, and a second run only updates it", () => {
  const issues = new Map();
  assert.match(run(issues, [{ repo: "o/a", held }]).out[0], /^held {2}o\/a u9 own deploy/);
  assert.deepEqual([...issues.keys()], [title("o/a")]);
  assert.ok(!run(issues, [{ repo: "o/a", held }]).calls.includes("issue create"));
});

test("the alarm closes once the repo takes updates, and a repo this run did not reach keeps its own", () => {
  const issues = new Map([[title("o/a"), 1], [title("o/b"), 2]]);
  assert.match(run(issues, [{ repo: "o/a", held: [] }, { repo: "o/c", held: [] }]).out[0], /^freed o\/a/);
  assert.deepEqual([...issues.keys()], [title("o/b")]);
});

test("an alarm that cannot be written is a warning, and the next repo still gets its own", () => {
  const f = fake(new Map());
  const out = [];
  let first = true;
  const gh = (a) => { if (a[1] === "create" && first) { first = false; throw new Error("HTTP 502"); } return f.gh(a); };
  heldAlarms({ gh, home: HOME, visited: [{ repo: "o/a", held }, { repo: "o/b", held }], log: (l) => out.push(l) });
  assert.match(out[0], /^warn {2}o\/a alarm: HTTP 502/);
  assert.match(out[1], /^held {2}o\/b/);
});

test("the pin of a repo with its own Worker deploy is planned as held, with the reason", async () => {
  const files = {
    ".github/workflows/gel.yml": `jobs:\n  gel:\n    uses: flisk-sh/gel/.github/workflows/gel.yml@${"a".repeat(40)} # v1\n`,
    ".github/workflows/deploy.yml": "on:\n  push:\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx wrangler@4 deploy\n",
  };
  const state = { target: "b".repeat(40), version: "v2", targetGuards: [], infoAt: () => ({ guards: [], unlistedBlocks: true, readsInputs: true }) };
  const { planned, skipped } = await planRepo([pin], { repo: "flisk-sh/x", read: (p) => files[p] ?? null, workflows: () => Object.keys(files), states: new Map([["pin", state]]), tree: () => ({ tree: [] }) });
  assert.deepEqual(planned, []);
  assert.match(skipped[0].held, /own deploy or release workflow: \.github\/workflows\/deploy\.yml/);
});

test("private repositories share one alarm that names none of them, and only a full look closes it", () => {
  const issues = new Map(), hush = { repo: "o/hush", isPrivate: true };
  const calls = [];
  const f = fake(issues);
  heldAlarms({ gh: (a) => { calls.push(a.join(" ")); return f.gh(a); }, home: HOME, visited: [{ ...hush, held }], privateTotal: 1, log: () => {} });
  assert.deepEqual([...issues.keys()], [title("a private repository")]);
  assert.doesNotMatch(calls.join("\n"), /hush|own deploy/);
  run(issues, [{ ...hush, held: [] }], null);
  run(issues, [{ ...hush, held: [] }], 2);
  assert.equal(issues.size, 1, "a run that saw only some private repositories proves nothing");
  run(issues, [{ ...hush, held: [] }], 1);
  assert.equal(issues.size, 0);
});

test("a repo whose name starts another repo's name neither takes nor closes that one's alarm", () => {
  const issues = new Map([[title("o/a-b"), 1], [title("o/a.si"), 2]]);
  assert.ok(run(issues, [{ repo: "o/a", held }]).calls.includes("issue create"));
  run(issues, [{ repo: "o/a", held: [] }]);
  assert.deepEqual([...issues.keys()], [title("o/a-b"), title("o/a.si")]);
});

// The template-tags producer: flisk-cli's list of starter templates follows their releases, forward only, and nothing else in the file moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planRepo } from "../lib/batch/plan.mjs";
import tags, { CHECK, FILE, TITLE, moveTags, newer } from "../lib/batch/template-tags.mjs";

const LIST = `{
  "$comment": "pins, by hand spacing",
  "templates": [
    { "id": "vue",  "repository": "flisk-sh/flisk-template-vue", "tag": "v1.0.0", "port": 3000 },
    { "id": "bati", "repository": "flisk-sh/flisk-template-bati", "tag": "v1.0.0", "port": 3000 }
  ]
}
`;
const missing = () => { throw Object.assign(new Error("gh: Not Found (HTTP 404)"), { stderr: "gh: Not Found (HTTP 404)" }); };
const apiOf = (latest, conclusion = "success") => (path) => {
  const [, repo, tag] = /^repos\/([^/]+\/[^/]+)\/(?:releases\/latest|commits\/([^/]+)\/check-runs\?check_name=.+)$/.exec(path);
  if (!latest[repo]) return missing();
  if (!tag) return { tag_name: latest[repo] };
  assert.deepEqual([tag, new URL(path, "https://x").searchParams.get("check_name")], [latest[repo], CHECK]);
  return { check_runs: conclusion ? [{ name: CHECK, conclusion }] : [] };
};
const plan = (latest, text = LIST, conclusion = "success") => tags.plan({ read: (p) => (p === FILE ? text : null), api: apiOf(latest, conclusion) });

test("a template with a newer release moves, one without a release stays, and the layout is kept", () => {
  const out = plan({ "flisk-sh/flisk-template-bati": "v1.1.0" });
  assert.deepEqual(out.files, [{ path: FILE, content: LIST.replace('bati", "tag": "v1.0.0"', 'bati", "tag": "v1.1.0"') }]);
  assert.match(out.body, /`bati`: v1\.0\.0 to \[v1\.1\.0\]\(https:\/\/github\.com\/flisk-sh\/flisk-template-bati\/releases\/tag\/v1\.1\.0\)/);
});

test("versions compare as numbers and never go back", () => {
  assert.equal(newer("v1.9.0", "v1.10.0"), true);
  assert.equal(newer("v2.0.0", "v1.10.0"), false);
  assert.equal(newer("v1.0.0", "v1.0.0"), false);
  assert.equal(newer("main", "v1.0.0"), false);
  assert.equal(newer("v1.0.0", "nightly"), false);
});

test("nothing to do: every tag is current, or the repo has no such list", () => {
  assert.match(plan({ "flisk-sh/flisk-template-vue": "v1.0.0" }).skip, /newest/);
  assert.match(tags.plan({ read: () => null, api: missing }).skip, /no examples/);
});

test("a release whose commit did not pass flisk up, or never ran it, stays out", () => {
  for (const conclusion of ["failure", null]) assert.match(plan({ "flisk-sh/flisk-template-vue": "v1.1.0" }, LIST, conclusion).skip, /passed flisk up/);
});

test("a template outside the org is not followed", () => {
  assert.match(plan({ "someone/app": "v9.0.0" }, LIST.replaceAll("flisk-sh/flisk-template-vue", "someone/app")).skip, /newest/);
});

test("a file whose tag stands before its repository is an error, not a wrong edit", () => {
  const swapped = '{"templates":[{"tag": "v1.0.0", "repository": "flisk-sh/a"},{"tag": "v1.0.0", "repository": "flisk-sh/b"}]}';
  assert.throws(() => moveTags(swapped, (r) => (r === "flisk-sh/a" ? "v1.1.0" : null)), /expected order/);
});

test("GitHub failing for another reason leaves the producer out of the run", async () => {
  const api = () => { throw Object.assign(new Error("HTTP 502"), { stderr: "HTTP 502" }); };
  const { planned, failed } = await planRepo([tags], { read: () => LIST, api });
  assert.deepEqual([planned.length, failed[0].error], [0, "HTTP 502"]);
});

test("it lands through the batch like the others", async () => {
  const { planned } = await planRepo([tags], { read: () => LIST, api: apiOf({ "flisk-sh/flisk-template-vue": "v1.1.0" }) });
  assert.deepEqual(planned.map((p) => [p.title, p.files.length]), [[TITLE, 1]]);
});

// The patterns CodeQL flagged in gel itself: they must stay fast on hostile input and still match what they matched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/docker-pip-binary/index.mjs";
import { madeBy } from "../lib/batch/plan.mjs";
import { cutLine } from "../lib/fix-sonar.mjs";
import * as land from "../lib/safe-deploy-land.mjs";
import * as deploy from "../lib/safe-deploy.mjs";
import { readFileSync } from "node:fs";

const fast = (f) => { const t = performance.now(); f(); assert.ok(performance.now() - t < 500, "took too long"); };
const pattern = (file, name) => { const m = new RegExp(`const ${name} = /(.*)/;`).exec(readFileSync(new URL(`../lib/${file}`, import.meta.url), "utf8")); return new RegExp(m[1]); };

test("pip install is found behind any flags, and hostile flags take no time", () => {
  for (const c of ["pip install x", "pip -q install x", "pip --proxy http://p:1 --no-cache-dir install x", "python3 -m pip --log=a.txt -v install x"]) assert.equal(hitsFor("Dockerfile", `RUN ${c}`).length, 1, c);
  fast(() => hitsFor("Dockerfile", `RUN pip -${"- -- -".repeat(5000)}`));
  fast(() => hitsFor("Dockerfile", `RUN pip -a${" --a -- --b".repeat(5000)}`));
});

test("wrangler deploy is found behind the runner's flags, and hostile flags take no time", () => {
  assert.ok(land && deploy);
  for (const re of [pattern("safe-deploy.mjs", "WRANGLER_DEPLOY"), pattern("safe-deploy-land.mjs", "RUNNER")]) {
    for (const c of ["npx wrangler@4 deploy", "npx --yes --ignore-scripts wrangler@4 deploy", "npx -y -- wrangler@4 deploy", "pnpm dlx wrangler@4 deploy"]) assert.equal(re.exec(c)?.[0], c);
    fast(() => re.test(`npx -${"-- -".repeat(20000)}`));
    fast(() => re.test(`npx${" -- -a".repeat(5000)}`));
  }
});

test("a headline must match a producer's title whole", () => {
  assert.equal(madeBy({ title: /^bump to [0-9a-f]+$/ }, "bump to 6fbcb34"), true);
  assert.equal(madeBy({ title: /bump to [0-9a-f]+/ }, "bump to 6fbcb34 by hand"), false);
  assert.equal(madeBy({ title: "a.b" }, "axb"), false);
});

test("a literal written into source code cannot close a script element", () => {
  const out = cutLine('s.replace(/<!--.*$/gm, "")');
  assert.doesNotMatch(out, /<!--/);
  assert.match(out, /\\u003c!--/);
});

// The home page of gel.flisk.si says only what the bench, the guard list and the guards themselves say (ADR 0084).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { homeFacts } from "../site/build.mjs";
import { FIVE, homePage } from "../site/home.mjs";
import { loadGuard } from "../lib/guards.mjs";

const facts = homeFacts(), page = homePage(facts);
const committed = readFileSync(new URL("../site/public/index.html", import.meta.url), "utf8");

test("each example on the first screen is the line that guard prints", async (t) => {
  const files = {
    "src/config.ts": `export const stripe = "${["sk", "live", "4eC39HqLyjWDarjtT1zdp7dcAbCd"].join("_")}";\n`,
    ".github/workflows/release.yml": "name: r\non: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: docker/build-push-action@master\n",
    "README.md": "[Setup](docs/setup.md)\n",
  };
  const ctx = { claim: "All tests pass", checkRuns: [{ name: "test", conclusion: "failure" }] };
  const root = mkdtempSync(join(tmpdir(), "gel-site-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  for (const [, name, , , , line] of FIVE) {
    const guard = await loadGuard(name);
    const { findings } = await guard.run({ root, files: Object.keys(files), read: (f) => files[f] ?? null, cfg: {}, ctx });
    const printed = findings.map((f) => (f.file === "(pull request)" ? f.message : `${f.file}:${f.line} ${f.message}`));
    assert.ok(printed.includes(line), `${name} prints ${JSON.stringify(printed)}`);
  }
});

test("there is one dot for each pull request with checks, coloured by what happened to it", () => {
  const field = /<div class="field"[^>]*>(.*?)<\/div>/.exec(page)[1], C = facts.bench.claims.summary;
  assert.equal(field.match(/<i/g).length, C.withChecks);
  assert.equal(field.match(/class="[rm]"/g).length, C.flagged);
  assert.equal(field.match(/class="m"/g).length, C.flaggedMerged);
});

test("every guard is listed, and only those that block without settings are marked", () => {
  for (const name of facts.guardNames) assert.ok(page.includes(`<li id="${name}"><code>${name}</code>`), name);
  assert.equal(page.match(/<\/code><em class="blk">/g).length, facts.blocks.length);
});

test("a guard the site does not know stops the build", () => {
  assert.throws(() => homePage({ ...facts, guardNames: [...facts.guardNames, "no-such-guard"] }), /out of sync/);
});

test("the header and the footer are the shared ones, and what the page loads from the site is there", () => {
  for (const html of [page, committed]) {
    assert.match(html, /flisk\.si\/assets\/bar\.js/);
    assert.match(html, /flisk\.si\/assets\/footer\.js/);
    assert.doesNotMatch(html, /<footer\b/);
  }
  const code = page + readFileSync(new URL("../site/public/assets/home.js", import.meta.url), "utf8");
  const own = new Set([...code.matchAll(/["'(](\/(?:assets\/)?[\w.-]+\.(?:js|svg|png|ico|woff2))["')]/g)].map((m) => m[1]));
  assert.ok(own.has("/assets/shield.js") && own.has("/assets/handjet.woff2"));
  for (const path of own) assert.ok(existsSync(new URL(`../site/public${path}`, import.meta.url)), path);
});

test("the words of the page are there without script", () => {
  const plain = page.slice(0, page.indexOf('<script type="application/json"'));
  for (const text of ["flisk-sh/gel@v1", "npx github:flisk-sh/gel run", "secret-scan", "What GEL misses"]) assert.ok(plain.includes(text), text);
});

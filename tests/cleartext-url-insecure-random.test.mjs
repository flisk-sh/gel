import assert from "node:assert/strict";
import { test } from "node:test";
import { hitsFor as urlHits, run as urlRun } from "../guards/cleartext-url/index.mjs";
import { hitsFor as randHits, run as randRun } from "../guards/insecure-random/index.mjs";

const H = "ht" + "tp://";

test("cleartext-url reports the line and host", () => {
  const h = urlHits("a.ts", `x\nconst A = "${H}api.acme.dev/v1";\n`);
  assert.equal(h.length, 1);
  assert.equal(h[0].line, 2);
  assert.match(h[0].message, /api\.acme\.dev/);
});

test("cleartext-url leaves loopback, namespaces and variables alone", () => {
  for (const s of [`"${H}localhost"`, `"${H}foo.localhost:1"`, `"${H}[::1]:80"`, `"${H}0.0.0.0"`, `"${H}www.w3.org/1999/xhtml"`, "`" + H + "${h}`", '"https://a.dev"', `"see ${H}a.dev here"`]) {
    assert.equal(urlHits("a.js", `const a = ${s};\n`).length, 0, s);
  }
});

test("cleartext-url reads workflows, not other yaml or markdown", () => {
  assert.equal(urlHits(".github/workflows/a.yml", `- run: wget ${H}a.dev/x\n`).length, 1);
  assert.equal(urlHits(".github/workflows/a.yml", `- run: wget https://a.dev/x # ${H}b.dev\n`).length, 0);
  assert.equal(urlHits("config.yml", `u: ${H}a.dev\n`).length, 0);
  assert.equal(urlHits("README.md", `"${H}a.dev"\n`).length, 0);
});

test("cleartext-url run() fails on a hit and passes when clean", () => {
  assert.equal(urlRun({ files: ["a.js"], read: () => `fetch('${H}a.dev')` }).pass, false);
  assert.equal(urlRun({ files: ["a.js"], read: () => "fetch('https://a.dev')" }).pass, true);
});

test("insecure-random flags calls in source, skips tests, builds and comments", () => {
  const call = "Math" + ".random()";
  assert.equal(randHits("a.ts", `const a = ${call};\n`).length, 1);
  assert.equal(randHits("a.ts", `x = ${call} + ${call};\n`).length, 1);
  assert.equal(randHits("a.test.ts", `${call};\n`).length, 0);
  assert.equal(randHits("build/a.js", `${call};\n`).length, 0);
  assert.equal(randHits("a.ts", `/* ${call} */\n`).length, 0);
  assert.equal(randHits("a.py", `${call}\n`).length, 0);
});

test("insecure-random run() fails on a hit and passes when clean", () => {
  assert.equal(randRun({ files: ["a.js"], read: () => "Math" + ".random()" }).pass, false);
  assert.equal(randRun({ files: ["a.js"], read: () => "crypto.randomUUID()" }).pass, true);
});

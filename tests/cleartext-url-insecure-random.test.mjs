import assert from "node:assert/strict";
import { test } from "node:test";
import { hitsFor as urlHits, run as urlRun } from "../guards/cleartext-url/index.mjs";
import { hitsFor as randHits, run as randRun } from "../guards/insecure-random/index.mjs";

test("cleartext-url reports the line and host", () => {
  const h = urlHits("a.ts", "x\nconst A = \"http://api.acme.dev/v1\";\n");
  assert.equal(h.length, 1);
  assert.equal(h[0].line, 2);
  assert.match(h[0].message, /api\.acme\.dev/);
});

test("cleartext-url leaves loopback, namespaces and variables alone", () => {
  for (const s of ["\"http://localhost\"", "\"http://foo.localhost:1\"", "\"http://[::1]:80\"", "\"http://0.0.0.0\"", "\"http://www.w3.org/1999/xhtml\"", "`http://${h}`", "\"https://a.dev\"", "\"see http://a.dev here\""]) {
    assert.equal(urlHits("a.js", `const a = ${s};\n`).length, 0, s);
  }
});

test("cleartext-url reads workflows, not other yaml or markdown", () => {
  assert.equal(urlHits(".github/workflows/a.yml", "- run: wget http://a.dev/x\n").length, 1);
  assert.equal(urlHits(".github/workflows/a.yml", "- run: wget https://a.dev/x # http://b.dev\n").length, 0);
  assert.equal(urlHits("config.yml", "u: http://a.dev\n").length, 0);
  assert.equal(urlHits("README.md", "\"http://a.dev\"\n").length, 0);
});

test("cleartext-url run() fails on a hit and passes when clean", () => {
  assert.equal(urlRun({ files: ["a.js"], read: () => "fetch('http://a.dev')" }).pass, false);
  assert.equal(urlRun({ files: ["a.js"], read: () => "fetch('https://a.dev')" }).pass, true);
});

test("insecure-random flags calls in source, skips tests, builds and comments", () => {
  assert.equal(randHits("a.ts", "const a = Math.random();\n").length, 1);
  assert.equal(randHits("a.ts", "x = Math.random() + Math.random();\n").length, 1);
  assert.equal(randHits("a.test.ts", "Math.random();\n").length, 0);
  assert.equal(randHits("build/a.js", "Math.random();\n").length, 0);
  assert.equal(randHits("a.ts", "/* Math.random() */\n").length, 0);
  assert.equal(randHits("a.py", "Math.random()\n").length, 0);
});

test("insecure-random run() fails on a hit and passes when clean", () => {
  assert.equal(randRun({ files: ["a.js"], read: () => "Math.random()" }).pass, false);
  assert.equal(randRun({ files: ["a.js"], read: () => "crypto.randomUUID()" }).pass, true);
});

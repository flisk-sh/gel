import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { run } from "../guards/agent-surface/index.mjs";

const grade = (files) => run({ files: Object.keys(files), read: (f) => (f in files ? files[f] : null) });

test("agent-surface imports nothing from node", () => {
  const src = readFileSync(new URL("../guards/agent-surface/index.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\bfrom\s+["']node:/);
  assert.doesNotMatch(src, /\brequire\(/);
});

test("an Organization entity without contactPoint and address is a finding", () => {
  const res = grade({
    "index.html": '<script type="application/ld+json">{"@type":"Organization","name":"Acme"}</script>',
  });
  assert.equal(res.pass, false);
  const messages = res.findings.map((f) => f.message).join("\n");
  assert.match(messages, /no contactPoint/);
  assert.match(messages, /no address/);
});

test("an Article's publisher Organization is not judged", () => {
  const res = grade({
    "blog.html": '<script type="application/ld+json">{"@type":"BlogPosting","publisher":{"@type":"Organization","name":"Flisk"}}</script>',
  });
  assert.equal(res.pass, true);
});

test("an @graph Organization needs contactPoint and address", () => {
  const res = grade({
    "index.html": '<script type="application/ld+json">{"@graph":[{"@type":"Organization","contactPoint":{"@type":"ContactPoint","contactType":"support","email":"a@example.com"},"address":{"@type":"PostalAddress","addressCountry":"SI"}}]}</script>',
  });
  assert.equal(res.pass, true);
});

test("llms.txt over 200 characters without a When-to-use section is a finding", () => {
  const long = "# Acme\n\n" + "Docs and pricing and a quickstart for the site. ".repeat(6);
  const res = grade({ "llms.txt": long });
  assert.equal(res.pass, false);
  assert.match(res.findings[0].message, /When to use/);
});

test("text/markdown without Vary: Accept or a Markdown 404 branch is a finding", () => {
  const res = grade({
    "src/worker.js": "const wantsMarkdown = (headers.get('accept') || '').includes('text/markdown');\nif (wantsMarkdown) return new Response('# Home', { headers: { 'content-type': 'text/markdown' } });\n",
  });
  assert.equal(res.pass, false);
  const messages = res.findings.map((f) => f.message).join("\n");
  assert.match(messages, /Vary: Accept/);
  assert.match(messages, /Markdown 404/);
});

test("trust pages under 500 characters and a missing /about are findings", () => {
  const res = grade({ "about.md": "# About\n\nShort.\n", "privacy.md": "# Privacy\n\nShort too.\n" });
  assert.equal(res.pass, false);
  const messages = res.findings.map((f) => f.message).join("\n");
  assert.match(messages, /characters of text/);
  assert.doesNotMatch(messages, /no \/about page/, "about exists, however short");
  const missingAbout = grade({ "privacy.md": "# Privacy\n\n" + "x ".repeat(400) });
  assert.match(missingAbout.findings.map((f) => f.message).join("\n"), /no \/about page/);
});

test("build output is not judged", () => {
  const res = grade({
    "_site/index.html": '<script type="application/ld+json">{"@type":"Organization"}</script>',
    "_site/privacy.html": "# Privacy\n",
  });
  assert.equal(res.pass, true);
});

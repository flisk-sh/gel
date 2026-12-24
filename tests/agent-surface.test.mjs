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

test("a self-describing OpenAPI spec passes", () => {
  const res = grade({
    "openapi.json": JSON.stringify({ openapi: "3.1.0", paths: { "/v1/pods": { get: { operationId: "listPods", description: "List pods.", responses: { 200: { description: "ok" } } } } } }),
  });
  assert.equal(res.pass, true);
  assert.deepEqual(res.findings, []);
});

test("an OpenAPI operation without operationId, description or responses is a finding", () => {
  const res = grade({
    "openapi.json": JSON.stringify({ openapi: "3.1.0", paths: { "/v1/pods": { post: {} } } }),
  });
  assert.equal(res.pass, false);
  const messages = res.findings.map((f) => f.message).join("\n");
  assert.match(messages, /no operationId/);
  assert.match(messages, /no description or summary/);
  assert.match(messages, /no responses/);
});

test("an API route with no spec and no llms.txt link is a finding", () => {
  const res = grade({ "src/index.js": "if (path.startsWith('/v1/pods')) return pods();\n" });
  assert.equal(res.pass, false);
  assert.match(res.findings[0].message, /publishes no OpenAPI spec/);
});

test("a spec served from source counts as published", () => {
  const res = grade({
    "src/index.js": "if (path === '/v1/pods') return pods();\nif (pathname === '/openapi.json') return spec();\nreturn json(404, { error: 'no route', code: 'not_found', hint: 'See /openapi.json.' });\n",
  });
  assert.equal(res.pass, true);
});

const routesAnApi = (files) => grade(files).findings.some((f) => /publishes no OpenAPI spec/.test(f.message));

test("a path string with no routing is not an API", () => {
  for (const text of [
    "const HEALTH = '/v1/models';\nspec.health = HEALTH;\n",
    "axios.get('/api/x', { params });\n",
    "const u = ok ? '/v1/a' : '/v1/b';\n",
    "const c = { health: '/v1/models' };\nstart(c.health);\n",
  ]) assert.equal(routesAnApi({ "src/a.ts": text }), false, text);
});

test("every usual way to route a path is an API", () => {
  for (const text of [
    "app.use('/api/', router);\n",
    "app.route('/api/x').get(h);\n",
    "fastify.route({ method: 'GET', url: '/v1/x', handler: h });\n",
    "new URLPattern({ pathname: '/v1/:id' });\n",
    "@Controller('/api/x')\nclass A {}\n",
    "if (['/api/a', '/api/b'].includes(path)) go();\n",
    "const P = { pods: '/v1/pods' };\nif (path === P.pods) go();\n",
  ]) assert.equal(routesAnApi({ "src/a.ts": text }), true, text);
  assert.equal(routesAnApi({ "src/app/api/x/route.ts": "const next = '/api/x/';\nexport const GET = h;\n" }), true);
});

test("bench scripts are not mistaken for API routes", () => {
  const res = grade({
    "scripts/bench.mjs": "fetch('https://fleet.flisk.si/v1/pods');\n",
    "src/index.js": "if (path === '/openapi.json') return spec();\n",
  });
  assert.equal(res.pass, true);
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

test("API errors need a machine-readable code and hint", () => {
  const spec = JSON.stringify({ openapi: "3.1.0", paths: { "/v1/pods": { get: { operationId: "listPods", description: "List pods.", responses: { 200: { description: "ok" } } } } } });
  const bad = grade({ "openapi.json": spec, "src/api.js": "if (path === '/v1/pods') return pods();\nreturn json(404, { error: 'no such API route' });\n" });
  assert.equal(bad.pass, false);
  assert.match(bad.findings.map((f) => f.message).join("\n"), /code and hint/);
  const good = grade({ "openapi.json": spec, "src/api.js": "if (path === '/v1/pods') return pods();\nreturn json(404, { error: 'no such API route', code: 'not_found', hint: 'See /openapi.json.' });\n" });
  assert.equal(good.pass, true);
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

const jsonLd = (o) => ({ "index.html": `<script type="application/ld+json">${JSON.stringify(o)}</script>` });
const contactPoint = { "@type": "ContactPoint", contactType: "support", email: "a@example.com" };
const address = { "@type": "PostalAddress", addressCountry: "SI" };

test("an Article's publisher in @graph is not judged as the site's Organization", () => {
  assert.deepEqual(grade(jsonLd({ "@graph": [{ "@type": "Article", publisher: { "@type": "Organization", name: "x" } }] })).findings, []);
});

test("an Organization's own fields are judged, not the words in the block", () => {
  const count = (o) => grade(jsonLd(o)).findings.length;
  assert.equal(count({ "@type": "Organization", contactPoint, address }), 0);
  assert.equal(count({ "@type": "Organization", contactPoint: {}, address: "Ljubljana" }), 2);
  assert.equal(count({ "@type": "Organization", contactPoint: { contactType: "support" }, address }), 1);
  assert.equal(count({ "@type": ["Organization", "Brand"] }), 2);
  assert.equal(count({ founder: { "@type": "Person" }, "@type": "Organization" }), 2);
  assert.equal(count({ "@graph": [{ "@type": "Organization", contactPoint: [contactPoint], address: { "@id": "#address" } }] }), 0);
  const org = { "@type": "Organization", "@id": "#org" };
  assert.equal(count({ "@graph": [{ ...org, contactPoint, address }, org] }), 0, "a reference is not a second Organization");
  assert.equal(count({ "@graph": [{ ...org, contactPoint }, { ...org, address }] }), 0, "one Organization in two nodes");
});

test("JSON-LD with template tags is still judged by its text", () => {
  const page = (body) => ({ "index.html": `<script type="application/ld+json">{ "@type": "Organization", "name": {{ site.title | jsonify }}${body} }</script>` });
  assert.equal(grade(page("")).findings.length, 2);
  assert.equal(grade(page(', "contactPoint": {}, "address": {}')).findings.length, 0);
});

test("build output and example scripts serve nothing", () => {
  const serve = "headers.set('content-type', 'text/markdown');\n";
  assert.deepEqual(grade({ "_site/app.js": serve, "examples/serve.js": serve, "build/api.js": "if (path === '/api/x') return x();\n" }).findings, []);
  assert.equal(grade({ "src/app.js": serve, "examples/ok.js": "'Vary: Accept'; 404; 'markdown'\n" }).findings.length, 2, "an example is no proof either");
});

test("every trust page is measured, not only the first of its kind", () => {
  const long = "word ".repeat(200);
  assert.deepEqual(grade({ "about.html": long, "a/privacy.html": long, "b/privacy.html": "short" }).findings.map((f) => f.file), ["b/privacy.html"]);
});

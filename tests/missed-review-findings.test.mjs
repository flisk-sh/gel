// Review comments on merged pull requests that were still true: #121 (status-declared), #175 (agent-surface), #521 (code alerts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { run as agentSurface } from "../guards/agent-surface/index.mjs";
import { run as statusDeclared } from "../house/flisk/status-declared/index.mjs";
import { rejectedFix } from "../lib/fix-alerts.mjs";

const over = (guard, cfg) => (files) => guard({ cfg, files: Object.keys(files), read: (f) => files[f] ?? null });
const grade = over(agentSurface, {});
const check = over(statusDeclared, { status: "active", owner: "@acme/core" });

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

test("wording beside a script or style on the same line is read, what is inside one is not", () => {
  const lines = (html) => check({ "index.html": html }).findings.map((f) => f.line);
  assert.deepEqual(lines("<script>init()</script><p>Now in beta</p>\n"), [1]);
  assert.deepEqual(lines("<p>Now in beta</p><style>\n.x{}\n</style>\n"), [1]);
  assert.deepEqual(lines("<script>\nconst mode = 'beta';\n</script >\n<p>Beta</p>\n"), [4]);
  assert.deepEqual(lines("<style>.beta{}</style><script>const a = 'beta';</script>\n"), []);
});

const title = "fix(security): change the code behind code-scanning alert";
const push = (login, after, activity_type = "push") => ({ activity_type, after, actor: { login } });
const pushes = [push("flisk-gel[bot]", "c2"), push("flisk-gel[bot]", "c1", "branch_creation")]; // newest first, as GitHub answers
const pr = (more = {}) => ({ isDraft: true, headRefOid: "c2", pushes, commits: [{ messageHeadline: `${title} #1` }], statusCheckRollup: [{ name: "test", conclusion: "FAILURE" }, { name: "lint", conclusion: "SUCCESS" }], ...more });

test("a person's amend that keeps the headline is not closed, nor is a branch with no push record", () => {
  assert.equal(rejectedFix(pr({ headRefOid: "c3", pushes: [push("octocat", "c3", "force_push"), ...pushes] })), false);
  assert.equal(rejectedFix(pr({ isDraft: false, headRefOid: "c3", pushes: [push("octocat", "c3", "force_push"), ...pushes] })), false);
  assert.equal(rejectedFix(pr({ pushes: undefined })), false);
  assert.equal(rejectedFix(pr({ headRefOid: "c3" })), false, "the record does not reach the head commit yet");
});

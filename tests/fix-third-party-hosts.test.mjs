// third-party-hosts and its fixer (ADR 0022): the guard finds loads from other hosts, the fixer serves them ourselves with their licences,
// keeps families, weights and font-display, updates the CSP, and stops where a licence does not allow it (Fontshare).
import { test } from "node:test";
import assert from "node:assert/strict";
import { run, refsOf, allowOf } from "../guards/third-party-hosts/index.mjs";
import { planThirdPartyHosts, cleanCsp, MAX_DOWNLOADS } from "../lib/fix-third-party-hosts.mjs";

const enc = (s) => new TextEncoder().encode(s);
const GSTATIC = (n) => `https://fonts.gstatic.com/s/inter/v13/${n}.woff2`;
const GOOGLE_CSS = [
  "/* cyrillic */", "@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; font-display: swap; src: url(" + GSTATIC("aaa") + ") format('woff2'); unicode-range: U+0301; }",
  "/* latin */", "@font-face { font-family: 'Inter'; font-style: normal; font-weight: 400; font-display: swap; src: url(" + GSTATIC("bbb") + ") format('woff2'); unicode-range: U+0000-00FF; }",
  "/* latin */", "@font-face { font-family: 'Inter'; font-style: normal; font-weight: 700; font-display: swap; src: url(" + GSTATIC("ccc") + ") format('woff2'); unicode-range: U+0000-00FF; }",
].join("\n");
const GURL = "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap";
const OFL = "Copyright 2020 The Inter Project Authors\n" + "This Font Software is licensed under the SIL Open Font License, Version 1.1. ".repeat(5);

function fakeGet(over = {}) {
  const calls = [];
  const table = {
    [GURL]: GOOGLE_CSS,
    "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt": OFL,
    "https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js": "/* maplibre */ var a=1;",
    "https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css": ".a{background:url(data:image/svg+xml;base64,AAA)}",
    "https://unpkg.com/maplibre-gl@5.6.0/package.json": JSON.stringify({ license: "BSD-3-Clause" }),
    "https://unpkg.com/maplibre-gl@5.6.0/LICENSE.txt": "BSD 3-Clause License\n".repeat(10),
    "https://api.cdnjs.com/libraries/three.js?fields=license": JSON.stringify({ license: "MIT" }),
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js": "var THREE={};",
    ...over,
  };
  for (const n of ["aaa", "bbb", "ccc"]) table[GSTATIC(n)] = `font-${n}`;
  const get = async (url, opts) => { calls.push({ url, ua: opts?.ua }); return table[url] == null ? { status: 404, bytes: new Uint8Array() } : { status: 200, bytes: enc(table[url]) }; };
  return { get, calls };
}
const repo = (files) => ({ files: Object.keys(files), read: (f) => files[f] ?? null });
const WORKER = (extra = {}) => ({ "wrangler.toml": 'name = "x"\nmain = "src/index.js"\n\n[vars]\nA = "1"\n', ...extra });
const PAGE = '<head>\n  <link rel="preconnect" href="https://fonts.googleapis.com">\n  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n  <link href="' + GURL + '" rel="stylesheet">\n</head>';

test("the guard finds fonts, styles and scripts from other hosts, in pages, css and code strings", () => {
  const f = { "index.html": PAGE + '<script src="https://unpkg.com/x@1.0.0/a.js"></script>', "a.css": "@import url('https://fonts.googleapis.com/css?family=X');", "src/p.js": "export const page = `<link rel=\"stylesheet\" href=\"https://cdnjs.cloudflare.com/ajax/libs/a/1/a.css\">`;" };
  const r = run({ files: Object.keys(f), read: (x) => f[x] });
  assert.equal(r.pass, false);
  assert.equal(r.findings.length, 3 + 1 + 1 + 1);
  assert.match(r.findings[0].message, /fonts\.googleapis\.com/);
});

test("own hosts, relative links, other rel values and test or vendor folders are not findings", () => {
  const f = { "index.html": '<link rel="stylesheet" href="/a.css"><script src="https://analytics.flisk.si/a.js"></script><link rel="canonical" href="https://example.com/"><link rel="alternate" href="https://other.dev/f">', "tests/x.html": PAGE, "vendor/y.html": PAGE };
  assert.equal(run({ files: Object.keys(f), read: (x) => f[x], cfg: { own_hosts: ["flisk.si"] } }).pass, true);
  assert.equal(run({ files: Object.keys(f), read: (x) => f[x] }).findings.length, 1, "nobody's host is ours by itself");
});

test("an allowed host needs a reason: with one it passes, without one the entry is a finding", () => {
  const f = { "index.html": '<script src="https://js.stripe.com/v3/"></script>' };
  const go = (cfg) => run({ files: ["index.html"], read: (x) => f[x], cfg });
  assert.equal(go({ third_party_hosts: { allow: [{ host: "stripe.com", reason: "payments load from Stripe" }] } }).pass, true);
  const bad = go({ third_party_hosts: { allow: [{ host: "js.stripe.com" }] } });
  assert.equal(bad.pass, false);
  assert.ok(bad.findings.some((x) => /no reason/.test(x.message)));
  assert.deepEqual(allowOf({ third_party_hosts: { allow: [{ host: "a.dev", reason: "x" }, { reason: "y" }, "b.dev"] } }).bad, ["entry 2", "b.dev"]);
});

test("Google Fonts: files, licence and a local stylesheet with the same families, weights and font-display", async () => {
  const { get } = fakeGet();
  const r = await planThirdPartyHosts({ ...repo(WORKER({ "src/index.js": "export const page = `" + PAGE + "`;" })), get });
  const by = Object.fromEntries(r.files.map((f) => [f.path, f]));
  const css = Object.entries(by).find(([p]) => /^public\/fonts\/fonts-[0-9a-f]{8}\.css$/.test(p))[1].content;
  assert.match(css, /font-family: 'Inter'; font-style: normal; font-weight: 400; font-display: swap; src: url\(inter-normal-400-cyrillic\.woff2\)/);
  assert.match(css, /font-weight: 700; font-display: swap; src: url\(inter-normal-700-latin\.woff2\)/);
  assert.ok(!css.includes("gstatic"));
  assert.ok(by["public/fonts/inter-normal-400-latin.woff2"].bytes.length > 0);
  assert.match(by["public/fonts/licenses/inter-OFL.txt"].content, /Open Font License/);
  assert.match(by["wrangler.toml"].content, /main = "src\/index.js"\n\n# Static files[^\n]*\n\[assets\]\ndirectory = "\.\/public"\n\n\[vars\]/);
  const code = by["src/index.js"].content;
  assert.match(code, /<link rel="stylesheet" href="\/fonts\/fonts-[0-9a-f]{8}\.css">/);
  assert.ok(!/googleapis|gstatic|preconnect/.test(code));
  assert.deepEqual(r.unresolved, []);
});

test("after the fix the guard passes, and a second run changes nothing", async () => {
  const { get } = fakeGet();
  const files = { "index.html": PAGE };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  const next = { ...files };
  for (const f of r.files) next[f.path] = f.content ?? "(binary)";
  assert.equal(run({ files: Object.keys(next), read: (x) => next[x] }).pass, true);
  assert.ok(next["fonts/licenses/inter-OFL.txt"] != null && next["index.html"].includes('href="fonts/fonts-'));
  const again = await planThirdPartyHosts({ ...repo(next), get });
  assert.deepEqual(again.files, []);
});

test("a family whose licence cannot be confirmed is left exactly as it was", async () => {
  const { get } = fakeGet({ "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt": null });
  const files = { "index.html": PAGE };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  assert.deepEqual(r.files.filter((f) => f.path !== "index.html"), []);
  assert.ok(!r.files.some((f) => f.path === "index.html"), "the page keeps its links");
  assert.match(r.unresolved[0].why, /licence of Inter is not one GEL can confirm/);
});

test("Fontshare is not self-hosted: the licence forbids it in a public repo, and the page keeps its link", async () => {
  const { get, calls } = fakeGet();
  const files = { "index.html": '<link rel="preconnect" href="https://api.fontshare.com"><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400&display=swap">' };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  assert.deepEqual(r.files, []);
  assert.match(r.unresolved[0].why, /Fontshare.*ITF Free Font License.*repository/);
  assert.equal(calls.length, 0, "nothing is downloaded");
});

test("scripts and styles from unpkg and cdnjs are downloaded with their licence, pinned by version", async () => {
  const { get } = fakeGet();
  const files = { "public/index.html": '<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css"><script src="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script><script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', "wrangler.toml": 'name = "x"\n[assets]\ndirectory = "./public"\n' };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  const paths = r.files.map((f) => f.path);
  for (const p of ["public/vendor/maplibre-gl-5.6.0/dist/maplibre-gl.js", "public/vendor/maplibre-gl-5.6.0/dist/maplibre-gl.css", "public/vendor/maplibre-gl-5.6.0/LICENSE.txt", "public/vendor/three.js-r128/three.min.js", "public/vendor/three.js-r128/LICENSE.txt", "public/index.html"]) assert.ok(paths.includes(p), p);
  const page = r.files.find((f) => f.path === "public/index.html").content;
  assert.ok(page.includes('src="/vendor/maplibre-gl-5.6.0/dist/maplibre-gl.js"') && page.includes('href="/vendor/maplibre-gl-5.6.0/dist/maplibre-gl.css"'));
  assert.match(r.files.find((f) => f.path === "public/vendor/three.js-r128/LICENSE.txt").content, /^MIT/);
});

test("an unpinned address, an unknown licence and a stylesheet that needs more files are reported, not changed", async () => {
  const { get } = fakeGet({ "https://unpkg.com/maplibre-gl@5.6.0/package.json": JSON.stringify({ license: "GPL-3.0" }), "https://api.cdnjs.com/libraries/three.js?fields=license": JSON.stringify({ license: "MIT" }) });
  const files = { "index.html": '<script src="https://unpkg.com/leaflet"></script><script src="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script>' };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  assert.deepEqual(r.files, []);
  assert.equal(r.unresolved.length, 2);
  assert.match(r.unresolved.map((u) => u.why).join("\n"), /GPL-3\.0/);
});

test("a repo with no assets folder it can use is reported", async () => {
  const { get } = fakeGet();
  const r = await planThirdPartyHosts({ ...repo({ "wrangler.jsonc": '{ "name": "x" }', "src/p.js": "`" + PAGE + "`" }), get });
  assert.deepEqual(r.files, []);
  assert.match(r.unresolved[0].why, /only edits wrangler\.toml/);
});

test("the CSP loses the hosts that are gone, and keeps 'self'", () => {
  const hosts = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
  assert.equal(cleanCsp("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src https://fonts.gstatic.com", hosts),
    "Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src https://fonts.gstatic.com");
  assert.equal(cleanCsp("const csp = \"default-src 'self'; font-src 'self' https://fonts.gstatic.com data:; content-security-policy\";", hosts), "const csp = \"default-src 'self'; font-src 'self' data:; content-security-policy\";");
  assert.equal(cleanCsp("script-src https://x.dev", hosts), "script-src https://x.dev");
});

test("a CSP in code is updated by the same run, only for hosts that really left", async () => {
  const { get } = fakeGet();
  const csp = "headers.set('Content-Security-Policy', \"default-src 'self'; style-src 'self' https://fonts.googleapis.com https://unpkg.com; font-src https://fonts.gstatic.com\");";
  const files = { "index.html": PAGE + '<script src="https://unpkg.com/leaflet"></script>', "src/index.js": csp };
  const r = await planThirdPartyHosts({ ...repo(files), get });
  const next = r.files.find((f) => f.path === "src/index.js").content;
  assert.match(next, /style-src 'self' https:\/\/unpkg\.com; font-src 'self'/, "unpkg stays: its script was not moved");
});

test("hostile input stays bounded: many links, many font blocks, no hang", async () => {
  const many = Array.from({ length: 400 }, (_, i) => `<script src="https://unpkg.com/p${i}@1.0.0/a.js"></script>`).join("\n");
  const blocks = Array.from({ length: 500 }, (_, i) => `@font-face { font-family: 'Inter'; src: url(${GSTATIC("n" + i)}); }`).join("\n");
  const { get, calls } = fakeGet({ [GURL]: blocks });
  const t = Date.now();
  await planThirdPartyHosts({ ...repo({ "index.html": many + PAGE }), get });
  assert.ok(calls.length <= MAX_DOWNLOADS + 2, `${calls.length} downloads`);
  assert.ok(Date.now() - t < 5000);
  assert.equal(refsOf("<link " + "a".repeat(500_000) + ' rel="stylesheet" href="https://x.dev/a.css">').length, 0);
});

test("the batch producer plans binary files as base64, skips repos that do not run GEL, and lists what it left", async () => {
  const producer = (await import("../lib/batch/third-party-hosts.mjs")).default;
  const { get } = fakeGet();
  const files = { ".github/workflows/gel.yml": "x", "wrangler.toml": 'name = "x"\n', "src/index.js": "export const page = `" + PAGE + '<link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400">`;' };
  const ctx = (over = {}) => ({ read: (f) => files[f] ?? null, tree: () => ({ tree: Object.keys(files).map((path) => ({ path, type: "blob" })) }), get, ...over });
  assert.match((await producer.plan(ctx({ read: (f) => (f === ".github/workflows/gel.yml" ? null : files[f] ?? null) }))).skip, /does not run GEL/);
  const out = await producer.plan(ctx());
  const font = out.files.find((f) => /inter-normal-400-latin\.woff2$/.test(f.path));
  assert.equal(Buffer.from(font.base64, "base64").toString(), "font-bbb");
  assert.match(out.body, /Left as they were/);
  assert.match(out.body, /Fontshare/);
  assert.match((await producer.plan(ctx({ read: (f) => (f === "src/index.js" ? "export default {}" : files[f] ?? null) }))).skip, /no font, style or script/);
});

test("a static site under a path gets addresses relative to each page", async () => {
  const { get } = fakeGet();
  const r = await planThirdPartyHosts({ ...repo({ "docs/index.html": PAGE, "docs/de/a.html": PAGE }), get });
  assert.match(r.files.find((f) => f.path === "docs/index.html").content, /href="fonts\/fonts-/);
  assert.match(r.files.find((f) => f.path === "docs/de/a.html").content, /href="\.\.\/fonts\/fonts-/);
  assert.ok(r.files.some((f) => f.path.startsWith("docs/fonts/")));
});

test("a build output folder is never written to: a Vite app gets public/, another build is left alone", async () => {
  const { get } = fakeGet();
  const files = { "wrangler.toml": 'name = "x"\n[build]\ncommand = "b"\n[assets]\ndirectory = "dist"\nrun_worker_first = ["/api/*"]\n', ".gitignore": "node_modules\ndist/\n", "src/page.js": "`" + PAGE + "`", "package.json": '{"scripts":{"build":"vite build"}}' };
  const vite = await planThirdPartyHosts({ ...repo(files), get });
  assert.ok(vite.files.some((f) => f.path.startsWith("public/fonts/")));
  assert.ok(!vite.files.some((f) => f.path.startsWith("dist/") || f.path === "wrangler.toml"));
  const other = await planThirdPartyHosts({ ...repo({ ...files, "package.json": '{"scripts":{"build":"bun scripts/build.mjs"}}' }), get });
  assert.deepEqual(other.files, []);
  assert.match(other.unresolved[0].why, /made by the build/);
});

test("a new assets folder never publishes files that already sit in public/; a page outside the served folder is left", async () => {
  const { get } = fakeGet();
  const taken = await planThirdPartyHosts({ ...repo({ "wrangler.toml": 'name = "x"\n', "public/notes.txt": "private", "src/p.js": "`" + PAGE + "`" }), get });
  assert.match(taken.files.find((f) => f.path === "wrangler.toml").content, /directory = "\.\/gel-static"/);
  assert.ok(taken.files.some((f) => f.path.startsWith("gel-static/fonts/")));
  const og = await planThirdPartyHosts({ ...repo({ "wrangler.toml": 'name = "x"\n[assets]\ndirectory = "./public"\n', "assets/og.html": PAGE }), get });
  assert.deepEqual(og.files, []);
  assert.match(og.unresolved[0].why, /not in public\//);
});

// The first rollout wrote a bare 'self' into a single-quoted JavaScript string and broke a repo's build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCsp } from "../lib/fix-third-party-hosts.mjs";
import { privacyHtml } from "../lib/privacy-served.mjs";
import { loadGuard } from "../lib/guards.mjs";

const hosts = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);
const parses = (code) => new Function(code);

test("the changed code still parses, whichever quotes hold the directive", () => {
  const sources = [
    "// content-security-policy\nconst a = ['default-src \\'none\\'', 'font-src https://fonts.gstatic.com'];",
    "// content-security-policy\nconst a = 'style-src https://fonts.googleapis.com; font-src https://fonts.gstatic.com';",
    "// content-security-policy\nconst a = [\"default-src 'self'\", 'font-src https://fonts.gstatic.com'];",
    "// content-security-policy\nconst a = \"font-src https://fonts.gstatic.com\";",
    "// content-security-policy\nconst a = `default-src 'none';\n font-src https://fonts.gstatic.com`;",
  ];
  for (const s of sources) {
    const out = cleanCsp(s, hosts);
    assert.doesNotMatch(out, /gstatic|googleapis/);
    assert.doesNotThrow(() => parses(out), out);
    assert.match(new Function(`${out}; return String(a);`)(), /font-src 'self'/);
  }
});

test("GEL's privacy page adds no seo-meta or agent-surface finding", async () => {
  const f = { "wrangler.toml": 'name = "x"\n', "public/privacy/index.html": privacyHtml("# Privacy\n\nText.\n"), "src/index.js": "export default {}" };
  for (const n of ["seo-meta", "agent-surface"]) {
    const g = await loadGuard(n);
    const found = g.run({ files: Object.keys(f), cfg: {}, read: (x) => f[x] ?? null }).findings.filter((x) => x.file.includes("privacy"));
    assert.deepEqual(found, [], n);
  }
});

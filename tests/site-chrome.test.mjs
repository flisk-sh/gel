// ADR 0030: every page of a Flisk site carries the shared bar; GEL adds it and opens the policy that would block it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addChrome, openCsp, builtCsp, planChrome } from "../lib/site-chrome.mjs";
import { missing } from "../house/flisk/site-chrome/index.mjs";

const bar = (q) => `<script src=${q}https://flisk.si/assets/bar.js${q} defer></script>`;
const foot = (q) => `<script src=${q}https://flisk.si/assets/footer.js${q} defer></script>`;

test("the tags are written in quotes that stay inside the string holding the page", () => {
  assert.equal(addChrome("a.js", "const p = `<!doctype html><title>x</title><p>x`;"), `const p = \`<!doctype html><title>x</title>${bar('"')}${foot('"')}<p>x\`;`);
  assert.ok(addChrome("a.js", `const p = '<!doctype html><title>x</title>';`).includes(bar('"')));
  assert.ok(addChrome("a.js", `const p = "<!doctype html><title>x</title>";`).includes(bar("'")));
  assert.ok(addChrome("a.js", `const p = "<!doctype html><meta charset=\\"utf-8\\"><title>x</title>";`).includes(bar('\\"')));
});

test("before </head>, on every page of the file, and no footer beside an own one or in an app shell", () => {
  assert.ok(addChrome("a.html", "<!doctype html><head><title>x</title></head><footer></footer>").includes(`${bar('"')}</head>`));
  assert.equal(addChrome("a.js", "a(`<!doctype html><title>a</title>`); b(`<!doctype html><title>b</title>`)").split("bar.js").length, 3);
  assert.deepEqual(missing('<!doctype html><title>x</title><div id="root"></div>'), ["bar"]);
  assert.deepEqual(missing("<footer></footer>"), ["bar"]);
});

test("a policy read whole is opened; one built from parts or sandboxed is left", () => {
  const out = openCsp(`h.set("content-security-policy", "default-src 'none'; style-src 'self'");`);
  for (const part of ["script-src https://flisk.si https://flisk.sh", "style-src 'self' https://flisk.si 'unsafe-inline'", "connect-src https://analytics.flisk.si"]) assert.ok(out.includes(part), part);
  assert.equal(openCsp(out), out);
  assert.match(openCsp("  Content-Security-Policy: default-src 'self'; script-src 'self'\n"), /script-src 'self' https:\/\/flisk\.si/);
  assert.match(openCsp(`const c = 'default-src \\'none\\'; script-src \\'self\\'';`), /script-src \\'self\\' https:\/\/flisk\.si/);
  for (const same of ["x = `default-src 'none'; ${FONTS}; base-uri 'none'`;", `x = "default-src 'none'; sandbox";`, `x = ["default-src 'none'", "script-src 'self'"];`, `x = "default-src https:; style-src https: 'unsafe-inline'";`]) assert.equal(openCsp(same), same);
  assert.ok(builtCsp("x = `default-src 'none'; ${FONTS}`;"));
});

test("one repo: pages get the bar, a page that stays bare gets its reason", () => {
  const files = { "public/index.html": '<!doctype html><title>x</title><link href="https://flisk.si/assets/a.css">', "src/sites.js": "const p = `<!doctype html><title>x</title>`;" };
  const out = planChrome((f) => files[f] ?? null, Object.keys(files), "chat");
  const got = Object.fromEntries(out.files.map((f) => [f.path, f.content]));
  assert.ok(got["public/index.html"].includes("bar.js"));
  assert.ok(got["src/sites.js"].startsWith("// gel:no-site-chrome draws a visitor's own site\n"));
  assert.ok(!got["src/sites.js"].includes("bar.js"));
});

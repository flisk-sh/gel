// A page that only sends the visitor on stays as it is: flisk-sh/connectors#485 put scripts into one whose policy lets none run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BAR, run } from "../house/flisk/site-chrome/index.mjs";
import { addChrome, planChrome } from "../lib/site-chrome.mjs";

const SITE = { "public/a.js": '<script src="https://flisk.sh/a.js"></script>' };
const forward = 'const page = `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${to}"><title>Connecting</title><p><a href="${to}">Continue</a></p>`;\n';
const plain = "const page = `<!doctype html><title>Hello</title><body><p>Hi</p></body>`;\n";

test("GEL neither asks for the header on a page that forwards nor adds it", () => {
  const tree = { ...SITE, "src/oauth.js": forward }, read = (f) => tree[f] ?? null;
  assert.deepEqual(run({ files: Object.keys(tree), read }).findings, []);
  assert.equal(planChrome(read, Object.keys(tree)).skip, "every page has the bar");
});

test("a real page in the same file still gets it, and is the one that is named", () => {
  const text = forward + plain, tree = { ...SITE, "src/oauth.js": text };
  assert.equal(run({ files: Object.keys(tree), read: (f) => tree[f] ?? null }).findings[0].line, 2);
  const [first, second] = addChrome("src/oauth.js", text).split("\n");
  assert.equal(`${first}\n`, forward);
  assert.ok(second.includes(BAR));
});

test("a page that loads itself again, or waits before it goes on, is a page", () => {
  for (const content of ["60", "5;url=/next"]) {
    const page = `<!doctype html><meta http-equiv="refresh" content="${content}"><title>x</title><p>x</p>`;
    assert.ok(addChrome("public/x.html", page).includes(BAR), content);
  }
});

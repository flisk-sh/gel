// The live half of docs/adr/0130: the Site watch opens a front page and asks if a visitor can type at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestGaps, PHONE, waitsForClick } from "../lib/best-sites.mjs";
import { openTab, withChrome } from "../lib/cdp.mjs";
import { findChrome } from "../lib/input-viewport.mjs";

test("a front page that waits for a click before typing is found", { skip: !findChrome() && "no Chrome here", timeout: 60_000 }, async () => {
  const page = (body) => `data:text/html,${encodeURIComponent(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body>${body}`)}`;
  const pages = [
    ['<h1>Check</h1><input id="d">', "#d"],
    ['<header><input id="s" type="search"></header><h1>Ask</h1><textarea name="q"></textarea>', "textarea[name=q]"],
    ['<h1>Check</h1><input id="d" autofocus>', null],
    ['<h1>Check</h1><div style="height:900px"></div><input id="d">', null],
    ['<h1>Check</h1><input id="d" data-autofocus="off">', null],
    ['<h1>News by mail</h1><input id="d" type="email"><input id="e">', null],
    ['<h1>Check</h1><div hidden><input id="d"></div>', null],
    ['<h1>Read</h1><p>no box</p>', null],
  ];
  const looks = await withChrome((browser) => Promise.all(pages.map(async ([body]) => {
    const tab = await openTab(browser, page(body), { ...PHONE, settleMs: 100 });
    try { return await tab.evaluate(waitsForClick); } finally { await tab.close(); }
  })));
  assert.deepEqual(looks, pages.map(([, box]) => box));
});

test("the line says which box, and how to leave one out", () => {
  const html = (status, text) => ({ status, headers: { "content-type": "text/html" }, text });
  const site = { host: "a.flisk.si", home: html(200, "word ".repeat(60)), nowhere: html(404, '<a href="/">home</a>') };
  assert.deepEqual(bestGaps({ ...site, box: null }), []);
  assert.match(bestGaps({ ...site, box: "#d" })[0].text, /the cursor in its main box \(#d: [^)]*data-autofocus="off"/);
});

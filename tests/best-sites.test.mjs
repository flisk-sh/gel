import { test } from "node:test";
import assert from "node:assert/strict";
import { bestGaps, PHONE, sideways, wordsOf } from "../lib/best-sites.mjs";
import { openTab, withChrome } from "../lib/cdp.mjs";
import { findChrome } from "../lib/input-viewport.mjs";

const host = "maps.flisk.si";
const answer = (status, text, type = "text/html; charset=utf-8") => ({ status, text, headers: { "content-type": type } });
const full = answer(200, `<body><h1>Maps</h1><p>${"word ".repeat(60)}</p></body>`);
const lost = answer(404, '<h1>Not found</h1><a href="/">Home</a>');
const text = (over) => bestGaps({ host, home: full, nowhere: lost, phone: null, ...over })[0]?.text ?? "";

test("a site that has it all is left alone", () => assert.deepEqual(bestGaps({ host, home: full, nowhere: lost, phone: null }), []));

test("a wrong address answers 404 and leads back", () => {
  assert.match(text({ nowhere: full }), /answers 200: answer 404/);
  assert.match(text({ nowhere: answer(404, "Not found", "text/plain") }), /shows a bare message/);
  // the page of an app, or one with the shared header, draws its links with a script
  assert.equal(text({ nowhere: answer(404, '<script src="https://flisk.si/assets/bar.js"></script>') }), "");
});

test("the HTML says something before a script runs", () => {
  assert.match(text({ home: answer(200, '<head><title>Trends by Flisk</title></head><body><div id="root"></div><script>let a = "many words here"</script></body>') }), /\(0 words/);
  assert.equal(wordsOf("<!-- no --><style>a b</style><noscript>one two</noscript><p>три чотири&nbsp;p5</p>"), 5);
  assert.equal(wordsOf("<header>one</header><SVG><text>no</text></SVG >two<script>never closed"), 2);
  const start = performance.now();
  wordsOf("<script".repeat(200_000));
  wordsOf("<!--".repeat(200_000));
  assert.ok(performance.now() - start < 2000);
});

test("what could not be read is not judged", () => {
  assert.equal(text({ home: answer(0, ""), nowhere: answer(403, "blocked"), phone: undefined }), "");
  assert.equal(text({ home: answer(200, "{}", "application/json"), nowhere: answer(200, "ok", "text/plain") }), "");
});

test("a page that moves sideways on a phone is found, with what sticks out", { skip: !findChrome() && "no Chrome here", timeout: 60_000 }, async () => {
  const page = (body) => `data:text/html,${encodeURIComponent(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${body}`)}`;
  const looks = await withChrome(async (browser) => {
    const out = [];
    for (const body of [
      '<p>fits</p><div style="overflow-x:auto"><table style="width:900px"><td>a table that scrolls in its box</table></div>',
      '<div class="hero" style="width:700px">wide</div>',
      '<style>html{overflow-x:hidden}</style><div style="width:700px">cut off</div>',
    ]) {
      const tab = await openTab(browser, page(body), { ...PHONE, settleMs: 100 });
      out.push(await tab.evaluate(sideways, PHONE.width));
      await tab.close();
    }
    return out;
  });
  assert.deepEqual(looks, [null, { over: 310, what: "div.hero" }, null]);
  assert.match(text({ phone: looks[1] }), /moves sideways by 310, first past the edge: div\.hero/);
});

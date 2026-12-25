// A link to gel.flisk.si shows a large picture in Slack, X, LinkedIn and WhatsApp only when these tags and the image agree.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { missing } from "../guards/seo-meta/index.mjs";

const html = readFileSync(new URL("../site/public/index.html", import.meta.url), "utf8");
const png = readFileSync(new URL("../site/public/og.png", import.meta.url));

test("the page has every tag a link preview needs", () => {
  assert.deepEqual(missing(html), []);
  assert.ok(html.includes('<meta property="og:image" content="https://gel.flisk.si/og.png">'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
});

test("the preview image is a 1200x630 PNG under 600 KB", () => {
  assert.equal(png.toString("latin1", 1, 4), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 600 * 1024);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixCodeScan, looseEndTag } from "../lib/fix-codescan.mjs";
import { hitsFor } from "../guards/html-sanitization/index.mjs";
import { ALERT_RULES } from "../lib/fixers.mjs";

const BAD = String.raw`const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");`;

test("the nightly loop looks for js/bad-tag-filter alerts, and the fix clears the guard", () => {
  assert.ok(ALERT_RULES["html-sanitization"].includes("js/bad-tag-filter"));
  const root = mkdtempSync(join(tmpdir(), "gel-tag-"));
  try {
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src/a.mjs"), BAD);
    const found = hitsFor("src/a.mjs", BAD);
    assert.equal(found.length, 1);
    assert.equal(fixCodeScan("html-sanitization", root, found).fixed, 1);
    const after = readFileSync(join(root, "src/a.mjs"), "utf8");
    assert.deepEqual(hitsFor("src/a.mjs", after), []);
    const re = new RegExp(/\/(.*)\/gi/.exec(after)[1], "gi");
    for (const h of ["<script>x</script>", "<script a>x</script >", "<script>x</script y>", "<style>x</style\n>"]) assert.equal(h.replace(re, ""), "", h);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("an end tag inside a string is left alone, and one half-fixed line is still reported", () => {
  assert.equal(looseEndTag(String.raw`el.innerHTML = "<script>go()<\/script>";`), null);
  assert.equal(hitsFor("a.mjs", String.raw`x.replace(/<script[^>]*>.*<\/script\b[^>]*>|<style>.*<\/style>/g, "")`).length, 1);
});

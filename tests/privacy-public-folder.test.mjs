import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFacts } from "../house/flisk/privacy-page/index.mjs";

const facts = (text) => collectFacts(["src/worker.js"], () => text);

test("a comment about the public/ folder is not a statement of what is public", () => {
  assert.deepEqual(facts("// A static page of this portal, in public/.\n// The Team page, built from web/ into public/app/.\n").publicText, []);
});

test("a sentence about what is public is still read", () => {
  assert.deepEqual(facts("// Every job page is public.\n").publicText, ["Every job page is public."]);
});

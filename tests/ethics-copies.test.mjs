// A copy of a blocked place, in an archive or a file service, is blocked too (connectors ADR 0174).
import test from "node:test";
import assert from "node:assert/strict";
import { judge } from "../templates/shared/ethics/ethics.js";

test("an archive or file-service copy of a blocked place is blocked, and is never trusted", () => {
  const list = { version: 1, anybody: [], trusted: { domains: ["good.org"], archive: [], github: [] }, blocked: { domains: ["bad.com"], archive: [], github: ["acme"] } };
  for (const address of ["https://web.archive.org/web/2024/https://bad.com/x", "https://cdn.jsdelivr.net/gh/acme/x@1/a.js"]) assert.equal(judge(address, list), "blocked", address);
  assert.equal(judge("https://web.archive.org/web/2024/https://good.org/", list), "unknown");
});

test("the other services that copy a page are read the same way", () => {
  const list = { version: 1, anybody: [], trusted: { domains: ["good.org"], archive: [], github: ["friend"] }, blocked: { domains: ["bad.com", "very-bad.com"], archive: [], github: ["acme"] } };
  const copies = (bad, github) => [
    `https://archive.ph/newest/https://${bad}/x`, `https://archive.today/20240101120000/http://${bad}/`, `https://archive.is/https://${bad}`, `https://archive.ph/2024/${bad}/x`,
    `https://r.jina.ai/https://${bad}/x`, `https://r.jina.ai/${bad}`, `https://translate.google.com/translate?sl=en&tl=uk&u=https%3A%2F%2F${bad}%2Fx`,
    `https://www-${bad.replaceAll("-", "--").replaceAll(".", "-")}.translate.goog/x?_x_tr_sl=en`,
    `https://cdn.statically.io/gh/${github}/x/main/a.js`, `https://raw.githack.com/${github}/x/main/a.html`, `https://rawcdn.githack.com/${github}/x/abc/a.html`,
    `https://htmlpreview.github.io/?https://github.com/${github}/x/blob/main/a.html`,
  ];
  for (const address of [...copies("bad.com", "acme"), ...copies("very-bad.com", "ACME")]) assert.equal(judge(address, list), "blocked", address);
  for (const address of copies("good.org", "friend")) assert.equal(judge(address, list), "unknown", address);
  for (const address of ["https://archive.ph/AbCd1", "https://archive.ph/", "https://r.jina.ai/", "https://translate.google.com/?sl=en", "https://translate.google.com/translate?u=", "https://htmlpreview.github.io/", "https://cdn.statically.io/img/acme/x", "https://raw.githack.com/acme", "https://.translate.goog/"]) assert.equal(judge(address, list), "unknown", address);
});

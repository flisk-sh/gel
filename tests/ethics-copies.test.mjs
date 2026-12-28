// A copy of a blocked place, in an archive or a file service, is blocked too (connectors ADR 0174).
import test from "node:test";
import assert from "node:assert/strict";
import { judge } from "../templates/shared/ethics/ethics.js";

test("an archive or file-service copy of a blocked place is blocked, and is never trusted", () => {
  const list = { version: 1, anybody: [], trusted: { domains: ["good.org"], archive: [], github: [] }, blocked: { domains: ["bad.com"], archive: [], github: ["acme"] } };
  for (const address of ["https://web.archive.org/web/2024/https://bad.com/x", "https://cdn.jsdelivr.net/gh/acme/x@1/a.js"]) assert.equal(judge(address, list), "blocked", address);
  assert.equal(judge("https://web.archive.org/web/2024/https://good.org/", list), "unknown");
});

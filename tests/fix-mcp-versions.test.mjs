// server/discover must offer what initialize answers (ADR 0085): GEL itself wrote a version a server did not speak.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDiscover } from "../lib/fix-mcp.mjs";

test("addDiscover offers only the versions that initialize answers", () => {
  const offered = (src) => /supportedVersions: (\[[^\]]*\])/.exec(addDiscover(src))?.[1];
  const reply = (value) => `  if (method === "initialize") return ok({ protocolVersion: ${value}, capabilities: { tools: {} } });\n`;
  // flisk-sh/pages#366: GEL offered 2025-06-18 there, and initialize answered it with 2025-03-26
  assert.equal(offered(`const PROTOCOL = "2025-03-26";\n${reply("PROTOCOL")}`), '["2026-07-28", "2025-03-26"]');
  assert.equal(offered(reply("'2025-06-18'")), '["2026-07-28", "2025-06-18"]');
  assert.equal(offered(reply("params?.protocolVersion || '2025-03-26'")), '["2026-07-28", "2025-06-18", "2025-03-26"]');
  const unknown = reply("negotiate(params)");
  assert.equal(addDiscover(unknown), unknown);
  const elsewhere = reply("VERSION");
  assert.equal(addDiscover(elsewhere), elsewhere);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { addressPlan } from "../lib/page-address.mjs";

// A Worker answers only the paths its routes name. A new address the config does not route never reaches the code that was changed.
const moves = [{ from: "/logout", to: "/auth/signout" }];
const sources = new Map([["worker.js", 'if (url.pathname === "/logout") return out();\n']]);

test("an address a Worker route holds after its host stays for a person", () => {
  const config = 'routes = [{ pattern = "code.flisk.si/logout", zone_name = "flisk.si" }]\n';
  const [plan] = addressPlan(moves, sources, new Map([["wrangler.toml", config]]));
  assert.deepEqual(plan.stuck, [{ file: "wrangler.toml", line: 1 }]);
});

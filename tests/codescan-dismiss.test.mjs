import { test } from "node:test";
import assert from "node:assert/strict";
import { approvalFor } from "../scripts/codescan-dismiss.mjs";

test("an approval covers its own code only", () => {
  const list = [{ repo: "o/r", rule: "x:S1", path: "a.ts", code: "return go( base," }];
  const alert = (start_line) => ({ rule: { id: "x:S1" }, most_recent_instance: { location: { path: "a.ts", start_line } } });
  assert.ok(approvalFor(list, "o/r", alert(2), ["", "  return go(", "    base,", "  );"]));
  assert.equal(approvalFor(list, "o/r", alert(2), ["", "  return go(", "    userInput,"]), undefined);
  assert.equal(approvalFor(list, "o/other", alert(2), ["", "  return go(", "    base,"]), undefined);
});

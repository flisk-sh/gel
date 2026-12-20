// flisk-sh/gel#240: the PR was merged by someone else, the repo had no findings left, and nothing closed the alarm.
import test from "node:test";
import assert from "node:assert/strict";
import { stuckRepos } from "../lib/stuck.mjs";

test("repos with an open alarm for this fixer are visited again", () => {
  const titles = ["GEL autofix stuck: frozen-install in flisk-sh/a", "GEL autofix stuck: docker-hardening in flisk-sh/b", "about GEL autofix stuck: frozen-install in flisk-sh/c"];
  const gh = () => JSON.stringify(titles.map((title) => ({ title })));
  assert.deepEqual(stuckRepos(gh, "flisk-sh/gel", "frozen-install"), ["flisk-sh/a"]);
});

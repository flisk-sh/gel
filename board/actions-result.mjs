// Turns a GEL record into the board's run result. Used by the board-agent workflow and tested in eval.test.mjs.
// Usage: node board/actions-result.mjs <record.jsonl> <base-sha>   (prints JSON)
import { readFileSync, existsSync } from "node:fs";
// absolute path, not a PATH lookup
const GIT = process.env.BOARD_GIT ?? ["/usr/bin/git", "/opt/homebrew/bin/git", "/usr/local/bin/git"].find((p) => existsSync(p)) ?? "/usr/bin/git";
import { execFileSync } from "node:child_process";
import { GATE } from "./gate.mjs";

export function result(recordText, files) {
  const last = recordText.trim().split("\n").filter(Boolean).pop();
  if (!last) return { state: "error", error: "GEL produced no record.", guards: [], failed: [], files };
  const guards = JSON.parse(last).results;
  const failed = GATE.filter((g) => guards.find((r) => r.guard === g)?.pass === false);
  return { state: failed.length ? "fail" : "pass", guards, failed, files };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [rec, base] = process.argv.slice(2);
  const files = execFileSync(GIT, ["diff", "--name-only", `${base}..HEAD`], { encoding: "utf8" }).split("\n").filter(Boolean).length;
  const out = files === 0 ? { state: "nochange", guards: [], failed: [], files } : result(existsSync(rec) ? readFileSync(rec, "utf8") : "", files);
  console.log(JSON.stringify(out));
}

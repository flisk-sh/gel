// gel endowment --write with a relative path is a path under --root. It wrote into the folder gel was started from,
// so measuring another repo's clone left the result in the caller's checkout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const GEL = fileURLToPath(new URL("../bin/gel.mjs", import.meta.url));

test("a relative --write lands under --root, and --merge reads the same file", () => {
  const root = mkdtempSync(join(tmpdir(), "gel-root-")), cwd = mkdtempSync(join(tmpdir(), "gel-cwd-"));
  try {
    const run = (event, ...more) => {
      writeFileSync(join(root, "answer.json"), JSON.stringify({ event, visitors: 40, endowed: 10 }));
      execFileSync(process.execPath, [GEL, "endowment", "--file", join(root, "answer.json"), "--write", "docs/endowment.json", "--root", root, ...more], { cwd, stdio: "pipe" });
    };
    run("owned");
    run("saved", "--merge");
    assert.deepEqual(JSON.parse(readFileSync(join(root, "docs/endowment.json"), "utf8")).entries.map((e) => e.event), ["owned", "saved"]);
    assert.equal(existsSync(join(cwd, "docs")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  }
});

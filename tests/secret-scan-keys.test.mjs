// A private key is its header and the key under it. Without this, test strings and help text blocked outside repositories.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../guards/secret-scan/index.mjs";

const head = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
const count = (text) => {
  const root = mkdtempSync(join(tmpdir(), "ss-"));
  writeFileSync(join(root, "a.rs"), text);
  return run({ root, files: ["a.rs"] }).findings.length;
};

test("a header alone is not a key, a header with a key is", () => {
  assert.equal(count(`let v = "${head}\\n-----END PRIVATE KEY-----";\n`), 0);
  assert.equal(count(`${head}\nMIIEowIBAAKCAQEAq7Lx2Vm9Tp4Wn8Kc3Hy6Bx1Fs5Dg0Jk8Zq\n`), 1);
});

test("the bench plants a private key that secret-scan counts", () => {
  const bench = readFileSync(new URL("../docs/bench/run.mjs", import.meta.url), "utf8");
  const make = bench.match(/id: "private-key".*make: (\(\) => .*) \},$/m)[1];
  assert.equal(count(`const GEL_BENCH = "${new Function(`return ${make}`)()()}";\n`), 1);
});

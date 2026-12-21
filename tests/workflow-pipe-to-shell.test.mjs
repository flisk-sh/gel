import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor, run } from "../guards/workflow-pipe-to-shell/index.mjs";

const wf = ".github/workflows/ci.yml";

test("curl piped into a shell in a workflow is flagged on its first line", () => {
  const text = "jobs:\n  a:\n    steps:\n      - run: curl -fsSL \\\n          https://raw.githubusercontent.com/tilt-dev/tilt/master/scripts/install.sh | bash\n";
  assert.deepEqual(hitsFor(wf, text).map((h) => h.line), [4]);
  assert.match(hitsFor(wf, text)[0].message, /S8482/);
});

test("a download that is checked before it runs passes, and run() reports per file", () => {
  const good = "      - run: |\n          curl -fsSLo i.sh https://x/i.sh\n          echo \"abc  i.sh\" | sha256sum -c -\n          bash i.sh\n";
  assert.deepEqual(hitsFor(wf, good), []);
  const files = { [wf]: good, ".github/workflows/b.yml": "      - run: wget -qO- https://x/i.sh | sudo sh\n" };
  const r = run({ files: Object.keys(files), read: (f) => files[f], cfg: {} });
  assert.equal(r.pass, false);
  assert.deepEqual(r.findings.map((f) => f.file), [".github/workflows/b.yml"]);
});

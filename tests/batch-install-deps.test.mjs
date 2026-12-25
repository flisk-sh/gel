// The install-deps producer: the exact old copy is replaced by the reviewed one, and nothing else is touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import producer, { OLD, PATH, SOURCE, blobId, safe } from "../lib/batch/install-deps.mjs";

const plan = (files, over = {}) => producer.plan({ fork: false, isPrivate: false, state: { script: "new\n", old: blobId("old\n") }, read: (p) => ({ ".github/workflows/gel.yml": "x", ...files })[p] ?? null, ...over });

test("blobId is the id git gives a file", () => assert.equal(blobId("hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a"));

test("a repo without the script, with an edited copy, private, a fork or without GEL is left alone", () => {
  assert.match(plan({}).skip, /no install-deps/);
  assert.match(plan({ [PATH]: "#!/bin/sh\necho mine\n" }).skip, /not the old copy/);
  assert.match(plan({ [PATH]: "x" }, { isPrivate: true }).skip, /private/);
  assert.match(plan({ [PATH]: "x" }, { fork: true }).skip, /fork/);
  assert.match(plan({ ".github/workflows/gel.yml": null }).skip, /does not run GEL/);
});

test("the old copy is replaced, can still be run, and a second run changes nothing", () => {
  assert.deepEqual(plan({ [PATH]: "old\n" }).files, [{ path: PATH, content: "new\n", mode: "100755" }]);
  assert.match(plan({ [PATH]: "new\n" }).skip, /not the old copy/);
});

test("only the script that was reviewed is taken", () => {
  const api = (path) => { assert.equal(path, `repos/${SOURCE.repo}/contents/${SOURCE.path}?ref=${SOURCE.ref}`); return { content: Buffer.from("echo changed\n").toString("base64") }; };
  assert.throws(() => producer.setup({ api }), /not the script that was reviewed/);
  assert.notEqual(OLD, SOURCE.blob);
});

test("packages run no install scripts, and a script with other lines is not taken", () => {
  const flisk = "  timeout 9 \\\n    bun install $args \\\n    --x >log 2>&1 # NOSONAR S6505: the image build needs lifecycle scripts (native modules); --concurrent-scripts bounds them\n";
  assert.equal(safe(flisk), "  timeout 9 \\\n    bun install --ignore-scripts $args \\\n    --x >log 2>&1\n");
  assert.throws(() => safe("bun install $args\n"), /does not have the lines/);
});

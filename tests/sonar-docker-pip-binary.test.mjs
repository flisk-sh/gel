import assert from "node:assert/strict";
import { test } from "node:test";
import { hitsFor, run } from "../guards/docker-pip-binary/index.mjs";

test("docker-pip-binary flags pip install and names the line of each call", () => {
  const h = hitsFor("Dockerfile", "FROM x\nRUN apt-get update \\\n && pip install -r r.txt\n");
  assert.equal(h.length, 1);
  assert.equal(h[0].line, 3);
  assert.match(h[0].message, /S8541/);
  assert.equal(hitsFor("Dockerfile", "RUN python -m pip install a\n").length, 1);
  assert.equal(hitsFor("Dockerfile", "RUN pip3 install a && pip install b\n").length, 2);
});

test("docker-pip-binary leaves --only-binary, comments and other files alone", () => {
  assert.equal(hitsFor("Dockerfile", "RUN pip install --only-binary :all: a\n").length, 0);
  assert.equal(hitsFor("Dockerfile", "RUN pip install --only-binary=:all: a\n").length, 0);
  assert.equal(hitsFor("Dockerfile", "# RUN pip install a\n").length, 0);
  assert.equal(hitsFor("Dockerfile", "RUN pip install a # NOSONAR\n").length, 0);
  assert.equal(hitsFor("run.sh", "RUN pip install a\n").length, 0);
  assert.equal(run({ files: ["Dockerfile"], read: () => "RUN pip install a\n" }).pass, false);
  assert.equal(run({ files: ["Dockerfile"], read: () => "FROM x\n" }).pass, true);
});

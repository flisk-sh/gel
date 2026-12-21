import { test } from "node:test";
import assert from "node:assert/strict";
import { hitsFor } from "../guards/docker-hardening/index.mjs";

const s6505 = (text) => hitsFor("Dockerfile", `FROM node:24\n${text}USER node\n`).filter((h) => /npx --yes/.test(h.message)).map((h) => h.line);

test("npx --yes in a RUN is flagged even when the package is pinned", () => {
  assert.deepEqual(s6505('RUN npx --yes create-next-app@16.4.6 app --ts \\\n  --eslint\n'), [2]);
  assert.deepEqual(s6505("RUN mkdir a && npx -y prisma@6.1.0 generate\n"), [2]);
});

test("npx without --yes, or with --ignore-scripts, passes", () => {
  assert.deepEqual(s6505("RUN npx prisma@6.1.0 generate\nRUN npx --yes --ignore-scripts x@1\nRUN echo -y\n"), []);
});

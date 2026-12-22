import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { explicitCopy, explicitLockCopy } from "../lib/fix-codescan.mjs";

const at = (dir, ...names) => names.map((n) => `${dir}/${n}`);

test("a folder without package.json gets its files named", () => {
  assert.equal(explicitCopy("COPY . .", "seed", at("seed", "Dockerfile", "make-data.py", "votes.sh")), "COPY make-data.py votes.sh ./");
  assert.equal(explicitCopy("COPY . .", "vote", at("vote", "Dockerfile", "app.py", "requirements.txt", "static/a.css", "templates/index.html", "tests/a.py")),
    "COPY app.py requirements.txt ./\nCOPY static ./static\nCOPY templates ./templates");
});

test("--chown is kept on every line, and so are dot files the image may need", () => {
  const files = at("app", ".actor/actor.json", ".gitignore", ".env.example", ".dockerignore", "Dockerfile", "package.json", "src/main.js");
  assert.equal(explicitCopy("COPY --chown=myuser . ./", "app", files), "COPY --chown=myuser package.json ./\nCOPY --chown=myuser .actor ./.actor\nCOPY --chown=myuser src ./src");
});

test("a plain copy of a package still leaves out dot files its package.json does not name", () => {
  assert.equal(explicitCopy("COPY . .", "web", at("web", ".eslintrc", "package.json", "src/a.js")), "COPY package.json ./\nCOPY src ./src");
});

test("another stage, another target, a variable owner and the repo root are left alone", () => {
  const files = at("app", "a.py");
  for (const l of ["COPY --from=build . .", "COPY . /srv", "COPY --chown=$USER . .", "COPY src .", "ADD . ."]) assert.equal(explicitCopy(l, "app", files), null, l);
  assert.equal(explicitCopy("COPY . .", ".", ["a.py"]), null);
});

test("package*.json names package.json, and the lockfile only when there is one", () => {
  const dir = mkdtempSync(join(tmpdir(), "gel-copy-"));
  try {
    writeFileSync(join(dir, "package.json"), "{}");
    assert.equal(explicitLockCopy("COPY --chown=myuser package*.json ./", dir), "COPY --chown=myuser package.json ./");
    writeFileSync(join(dir, "package-lock.json"), "{}");
    assert.equal(explicitLockCopy("COPY package*.json ./", dir), "COPY package.json package-lock.json ./");
    assert.equal(explicitLockCopy("COPY package.json ./", dir), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Which curl on a line counts, and which targets are local. The cases.json of the guard covers whole files.
import assert from "node:assert/strict";
import { test } from "node:test";
import { hitsFor, run } from "../guards/curl-https-only/index.mjs";

const hits = (line) => hitsFor("a.sh", `#!/bin/bash\n${line}\n`).length;

test("a curl that runs is a hit, however it is started", () => {
  for (const line of [
    "curl -fsSL https://a.com/x -o x",
    "sudo curl -fsSL https://a.com/x",
    "timeout 5 curl a.com/x",
    "if ! curl -sf \"$URL\"; then exit 1; fi",
    "get() { curl \"$1\"; }",
    "source <(curl -s https://a.com)",
    "x=`curl -s https://a.com`",
    "sh -c \"$(curl -fsSL https://a.com)\"",
    "cmd=(curl -fsSL https://a.com)",
    "CURL=\"curl -fsSL\"; $CURL https://a.com",
    "log curl -fsSL https://a.com -o b",
    "which curl && curl -s https://a.com",
  ]) assert.equal(hits(line), 1, line);
});

test("the word curl as data is not a hit", () => {
  for (const line of [
    "sudo apt-get install curl -y",
    "brew install curl jq",
    "command -v curl >/dev/null || exit 1",
    "for t in curl jq; do :; done",
    "grep -q 'curl -s https' file",
    "die 'curl -f https://a.com failed'",
  ]) assert.equal(hits(line), 0, line);
});

test("a local target is not a hit, with or without a scheme", () => {
  for (const line of [
    "curl localhost:4200/scan",
    "curl --url http://localhost:1",
    "curl http://[::1]:8080/x",
    "curl \"http://$name.localhost:81/\"",
    "curl \"${URL:-http://localhost:3000}/h\"",
    "curl --header=\"Host: a.localhost\" \"$url\"",
    "curl -H 'Host: a.localhost' \"${{ env.URL }}/x\"",
    "curl -H 'Host: a.localhost' \"${url%/}/x\"",
    "curl --resolve a.example:80:127.0.0.1 http://a.example/x",
  ]) assert.equal(hits(line), 0, line);
});

test("a remote or unknown target is a hit even when something else on the line is local", () => {
  for (const line of [
    "curl -x http://localhost:3128 https://a.com",
    "curl -o localhost https://a.com",
    "curl http://localhost@evil.com/x",
    "curl \"$URL\" http://localhost/x",
    "curl --resolve \"$(pin \"$url\")\" \"$url\"",
    "curl -H 'Host: api.localhost' https://a.com",
  ]) assert.equal(hits(line), 1, line);
});

test("a baselined file passes until it gets one more hit", () => {
  const cfg = { curl_https_only: { baseline: { "a.sh": 1 } } };
  const grade = (body) => run({ files: ["a.sh"], cfg, read: () => `#!/bin/bash\n${body}` }).pass;
  assert.equal(grade("curl \"$A\"\n"), true);
  assert.equal(grade("curl \"$A\"\ncurl \"$B\"\n"), false);
});

test("a crafted target does not make the guard hang", () => {
  for (const part of ["${{", "${a}", "${a", "$a", "[", "a@", "x:", "$("]) {
    const start = performance.now();
    hits(`curl "${part.repeat(500)}${"}".repeat(1000)}!x"`);
    const ms = performance.now() - start;
    assert.ok(ms < 1000, `${part} took ${Math.round(ms)} ms`);
  }
});

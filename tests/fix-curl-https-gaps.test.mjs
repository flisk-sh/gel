// S6506 lines the first full run left: an output file named by a variable, a URL on the next line, a URL held in a variable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { curlHttpsOnly } from "../lib/fix-codescan.mjs";

test("an output file variable is not the URL", () => {
  assert.equal(curlHttpsOnly('curl -fsSL "https://github.com/o/r/releases/latest/download/a.zip" -o "$tmp/app.zip" || {'), 'curl --proto =https -fsSL "https://github.com/o/r/releases/latest/download/a.zip" -o "$tmp/app.zip" || {');
});

test("the URL on the continuation line counts", () => {
  const rest = ['            "https://github.com/tilt-dev/tilt/releases/download/v${V}/tilt.tgz"', "          sudo tar -xz"];
  assert.equal(curlHttpsOnly('          curl -fsSL -o "$RUNNER_TEMP/tilt.tgz" \\', { rest }), '          curl --proto =https -fsSL -o "$RUNNER_TEMP/tilt.tgz" \\');
  assert.equal(curlHttpsOnly('          curl -fsSL -o "$RUNNER_TEMP/t.tgz" \\', { rest: ['            "http://example.com/t.tgz"'] }), null);
});

test("a URL held in a variable counts only when the file sets that variable to https", () => {
  const text = 'releases="https://github.com/flisk-sh/releases/releases"\n';
  assert.equal(curlHttpsOnly('  checksums="$(curl -fsSL "$releases/download/$tag/checksums.txt")"', { text }), '  checksums="$(curl --proto =https -fsSL "$releases/download/$tag/checksums.txt")"');
  assert.equal(curlHttpsOnly('  tag="$(curl -fsSLI -o /dev/null -w \'%{url_effective}\' "$releases/latest")"', { text }), '  tag="$(curl --proto =https -fsSLI -o /dev/null -w \'%{url_effective}\' "$releases/latest")"');
  assert.equal(curlHttpsOnly('curl -fsSL "$releases/x"', { text: 'releases="$1"\n' }), null);
  assert.equal(curlHttpsOnly('curl -fsSL "$other/x"', { text }), null);
});

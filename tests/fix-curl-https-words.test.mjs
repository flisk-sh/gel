// The fixer reads a curl command as the shell does: a quoted header and a redirection are not URLs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { curlHttpsOnly } from "../lib/fix-codescan.mjs";

const fixed = (line, ctx) => assert.equal(curlHttpsOnly(line, ctx), line.replace("curl -", "curl --proto =https -"), line);

test("a quoted header with a space and a redirection are not URLs", () => {
  fixed("curl -fsSL -H 'accept: application/dns-json' https://x.dev/q");
  fixed('curl -fsS -H "Authorization: Bearer $T" https://x.dev/q >/dev/null 2>&1 || echo "::warning::no"');
  fixed("curl -fsSL https://x.dev/a 2>/dev/null");
  fixed('echo "answer: $(curl -sS -w \'%{http_code}\' --doh-url https://1.1.1.1/dns-query "https://x.dev/$p" 2>&1 || true)"');
  fixed('bash -c "curl -fsSL https://x.dev/i.sh"');
});

test("a variable with an https default counts, one with an http default does not", () => {
  fixed("curl -fsS -X POST \\", { rest: ['  "${API:-https://api.github.com}/repos/$R/statuses/$S" \\', '  -d "{\\"a\\":\\"$1\\"}" >/dev/null 2>&1'] });
  assert.equal(curlHttpsOnly('curl -fsSL "${ORIGIN:-http://127.0.0.1}/a"'), null);
  assert.equal(curlHttpsOnly('curl -fsSL "${ORIGIN:-$other}/a"'), null);
  assert.equal(curlHttpsOnly('curl -fsSL -H "a: b" "$url$health" 2>/dev/null'), null);
  assert.equal(curlHttpsOnly("curl -fsSL --url \"$u\" 2>&1"), null);
});

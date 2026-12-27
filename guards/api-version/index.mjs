// api-version: the addresses of a new API carry a version, so that a breaking change can get a new address (/v2) while the old one goes on.
// Only an API this pull request adds is judged: an address that works must not change. An API that takes its version from a header, a
// parameter or a dated media type has one too.
import { apiOf, lineOf, some, specsOf } from "../../lib/api-file.mjs";

export const name = "api-version";
// answers about the service itself, the same in every version
const PLAIN = /^\/(?:$|\.well-known\/|(?:health|healthz|livez|readyz|ready|status|ping|metrics|mcp|openapi\.(?:json|ya?ml)|swagger\.json|docs)\/?$)/i;

export function run({ files, read, changes, readBase }) {
  const findings = [];
  for (const { file, text, doc, fresh } of specsOf({ files, read, changes, readBase })) {
    if (fresh.some((o) => o.params.some((p) => /version/i.test(p.name ?? "")))) continue;
    const bare = [...new Set(fresh.filter((o) => !PLAIN.test(o.path) && !apiOf(doc, o.path)).map((o) => o.path))];
    if (bare.length) findings.push({ file, line: lineOf(text, bare[0]), message: `a new API with no version in its addresses (${some(bare)}): put it under /v1, so that a breaking change can go to /v2` });
  }
  return { pass: findings.length === 0, findings };
}

# 0016. Tag filter alerts are fixed by a rule

Date: 2026-12-21. Status: accepted.

## Context

CodeQL's `js/bad-tag-filter` reports a regular expression that ends a script or style element only at `</script>`. A browser also
ends it at `</script >` and `</script x>`. The `html-sanitization` guard saw this, but its fixer had no rewrite and the nightly loop
did not look for the alert, so gel's own three stayed open until a person fixed them (#460).

## Decision

`gel fix html-sanitization` rewrites the end tag in such a filter to `<\/script\b[^>]*>` (the same for style), and
`js/bad-tag-filter` joins its rules in `ALERT_RULES`, so the nightly loop finds repos by it. The new pattern matches all the old one
did, plus the variants a browser accepts, so ADR 0002 holds. An end tag inside a string and a test file are not touched.

## Alternatives

- Parse the HTML instead: right for untrusted input, but not a one-line rewrite, and it adds a dependency to each repo.
- Leave it to a person: the same small edit in every repo.

## Consequences

- The guard accepts the fixed form, so it no longer reports a one-pass strip on such a line.
- A filter without the `i` flag still misses `</SCRIPT>`; its CodeQL alert stays open for a person.

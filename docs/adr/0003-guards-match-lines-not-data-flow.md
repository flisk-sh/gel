# Guards match lines, not data flow

## Context

Many SonarCloud and CodeQL security rules follow a value from input to use.

## Decision

A guard reads files as text and matches lines. It does not trace data flow.

## Alternatives

Build taint analysis into GEL (a large engine that would still trail the scanners); run a scanner inside GEL (slow, needs accounts and tokens, and guards could no longer run in a browser).

## Consequences

Injection and traversal rules stay with SonarCloud and CodeQL. A weekly job (`scripts/sonar-parity.mjs`) lists what GEL misses, and the taint rules stay on that list.

# A fixer only rewrites where behaviour stays the same

## Context

Fixer pull requests merge themselves, and no person reads most of them.

## Decision

A fixer rewrites only when it can show the program does what it did before. Otherwise it lists the finding as unresolved. It never rewrites a privileged checkout of a pull request's own code.

## Alternatives

Fix every finding and let CI catch breakage (CI does not exercise deploy and release paths); have a model write the fix (not repeatable, and it cannot prove the behaviour).

## Consequences

Some findings stay open for a person. The guards, not the fixer, judge whether the result is better.

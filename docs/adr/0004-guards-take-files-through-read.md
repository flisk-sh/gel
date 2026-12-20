# Guards take files through `read` and avoid Node modules

## Context

Cilytics runs guards in a browser on files it fetched.

## Decision

A guard takes `{ files, read, cfg }` and reads only through `read`. A new guard imports no `node:` module.

## Alternatives

Let guards use `node:fs` (simpler, but they would run only on a checkout).

## Consequences

`tests/browser-safe.test.mjs` checks this for `pinned-actions` and `workflow-permissions` only, because those are the ones run in a browser today. `dead-links` and `next-cta` already import Node, so they cannot run there.

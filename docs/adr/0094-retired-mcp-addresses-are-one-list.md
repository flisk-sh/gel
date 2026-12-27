# 0094. Retired MCP addresses are one list

Date: 2026-12-27. Status: accepted as part of [ADR 0085](0085-a-value-that-several-repositories-share-is-checked-against-one-list.md).

## Context

ADR 0085 says that `mcp-address` compares a repository with the addresses that are retired. It leaves open how the list is written and which files are read.

## Decision

`mcp_retired` is a key of `docs/gel.json`, set by a repository or by its house: a list of `{ "old": "host or host/path", "new": "address", "why": "..." }`. The Flisk house lists
`mcp.flisk.sh` and `helpdock.flisk.sh`. A second host is a custom domain of a Worker that serves `/mcp`, outside `env.` sections, where `www.` does not count.

## Alternatives

- Read every file, also history and test results. They say what was true then, and changing them would be wrong.
- Ask the servers. The check would then need the network, and an old address answers on purpose.

## Consequences

A new retired address is one line in the house. The check does not see a listing in a directory outside our repositories.

# 0096. MCP versions are read from the server's source

Date: 2026-12-27. Status: accepted as part of [ADR 0085](0085-a-value-that-several-repositories-share-is-checked-against-one-list.md).

## Context

ADR 0085 says that `mcp-versions` reads the source first and the stored probe where there is one. The servers are written in different styles.

## Decision

`mcp_versions` is a key of `docs/gel.json`, set by a repository or by its house: the list of versions a server offers. The check reads a file that compares a method with `initialize` or `server/discover`,
and takes only what that file writes down: strings, constants and lists of the same file. `2026-07-28` is offered by `server/discover` and not by `initialize`. `gel mcp-probe` asks `initialize` once more
with the version `1900-01-01` and sets `protocol.repeats` in the result when the server says it back. That request is not a step and fails no probe.

## Alternatives

- Ask every live server. The check would need the network, and a repository with no address would not be read.
- Guess a version that comes from another file. A wrong guess reports a server that is right.

## Consequences

A server that builds its list elsewhere is not judged from source. A stored probe gets the new field the next time it is measured.

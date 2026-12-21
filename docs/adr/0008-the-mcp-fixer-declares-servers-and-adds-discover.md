# 0008. The mcp-server fixer declares servers and adds server/discover

Date: 2026-12-20. Status: accepted.

## Context

Most "GEL autofix stuck: mcp-server" alarms were findings the fixer had no fix for: a server with no `mcp_server` in
`docs/gel.json`, one that only answers the legacy `initialize` handshake, or a tool that only lacks a title (which
waited for a rate-limited model).

## Decision

The fixer declares a server from its wrangler custom domain (or a zone route covering `/mcp`, as `[[routes]]` tables or inline tables), only when a live probe of it passes. It answers
`server/discover` with the server's own `initialize` reply. It titles a tool from its name. `docs/gel.json` joins
the files an MCP fix may touch. A repo with the guard "off" is left alone.

## Alternatives

A person adds each declaration and handler (the alarms stay until somebody does). A model writes the handler (rate
limits, and unreviewed server code).

## Consequences

An MCP fix can change `docs/gel.json`. A server behind a key with no entry in GEL_MCP_KEYS still raises its alarm.
The repo's CI and scripts/mcp-verify.mjs stay the check on the added handler.

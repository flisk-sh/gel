# 0135. What visitors did reaches GEL through Traces

Status: Accepted (2026-12-30, asked by Kate).

## Why

A page was changed to lower its bounce rate without reading what visitors did on it. Reading that needs an Analytics sign-in. Kate asked that it is read from Flisk Traces only.

## Decision

Trace watch reads the `sampled` rows that Analytics sends Traces once a day (analytics ADR 0035), and writes them to `usage.json` on the branch `trace-notes` of flisk-sh/.github-private. It never goes into trace-watch.json or a log. A fault in reading it does not stop the watch of the errors.

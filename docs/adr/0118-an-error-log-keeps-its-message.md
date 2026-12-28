# 0118. An error log keeps its message

Date: 2026-12-28. Status: accepted.

## Context

Flisk Traces reads the errors that Cloudflare keeps for our Workers. Several of them held only a label and a line of the stack, such as the label of the job board's handler and `at mcp`. The code was `console.error('label', error)`. The message was gone, so Gel's fixer could only write the look `unclear`, and the error waited.

## Decision

The guard `error-log-keeps-message` flags that form in a repository with a wrangler file. It starts at report level like every new guard. The fix is mechanical: write the error into the first string as text.

## What this does not do

It does not prove how Cloudflare formats every kind of log. It rests on the rows we saw. It does not look at `console.warn`, which Traces does not read.

## The fixer's room for Trace groups

The run of 09:20 UTC on the same day left its Trace groups for later, because red checks had filled the four repositories that one run may take. So none of these errors was looked at. `docs/trace-groups.md` now says that its causes have their own room. The limit of three causes stays.

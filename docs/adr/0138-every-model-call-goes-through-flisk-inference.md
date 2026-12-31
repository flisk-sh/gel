# 0138. Every model call goes through Flisk Inference

Status: accepted by the owner, 2026-12-31

## Context

The owner's rule is that all AI goes through Flisk Inference, and GEL gets no Anthropic key. Two places could still call Claude with one: `gel fix mcp-server` as a second choice, and the "claude" engine of the board agent.

## Decision

Both are removed. A model call in GEL's jobs uses `FLISK_INFERENCE_KEY`. Without it the work is left for a person and reported.

The board's local mode still runs the Claude Code on the person's own computer: that is their sign-in, not a key of ours.

## Consequences

Board tasks in GitHub Actions use the small model only.

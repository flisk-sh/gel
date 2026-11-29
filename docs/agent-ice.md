# Which internal agents can GEL / Flisk use?

ICE: impact x confidence x ease, each 1-10. Source: the 53 case studies on https://internal-agents.com (public descriptions only, not tested by us).
Impact = how much it improves GEL or Flisk. Confidence = how sure we are the idea carries over. Ease = effort to adopt it here.

| Agent | What we would take | I | C | E | ICE | Phase | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| HubSpot Sidekick | A second Judge agent that drops weak draft review comments before posting, so GEL reports less noise | 8 | 8 | 7 | 448 | P0 | [entry](https://internal-agents.com/agents/hubspot-sidekick): Judge Agent evaluates each draft comment |
| PostHog StampHog | Fail-closed deterministic gates first, then an LLM check for showstoppers: the GEL guards as the gate | 8 | 8 | 6 | 384 | P0 | [entry](https://internal-agents.com/agents/posthog-stamphog): deterministic safety gates, label-triggered |
| Uber uReview | Generate, grade, filter and dedupe findings before they are posted | 7 | 8 | 6 | 336 | P0 | [entry](https://internal-agents.com/agents/uber-ureview): grades, filters, deduplicates |
| Slack security investigation | A Critic that scores each finding for confidence; same idea as the evidence rule in `ice-score` | 6 | 7 | 6 | 252 | P1 | [entry](https://internal-agents.com/agents/slack-context-system): Critic scores each finding |
| Cloudflare AI Code Reviewer | Merge block for serious findings only | 6 | 7 | 6 | 252 | P1 | [entry](https://internal-agents.com/agents/cloudflare-code-reviewer): merge blocks for serious findings |
| DoorDash code review | Grounded, high-confidence findings over many comments | 7 | 7 | 6 | 294 | P1 | [entry](https://internal-agents.com/agents/doordash-code-review): grounded high-confidence findings |
| Spotify Honk | GEL as the trusted CI tool a background coding agent must pass | 7 | 7 | 5 | 245 | P1 | [entry](https://internal-agents.com/agents/spotify-honk-xirp): trusted CI tools plus LLM diff evaluation |
| Dropbox Deflaker | Agent that repairs flaky tests so `checks-green` stops failing for nothing | 6 | 6 | 5 | 180 | P1 | [entry](https://internal-agents.com/agents/dropbox-deflaker) |
| Bitrise Kolega | CI triage in Slack | 5 | 5 | 4 | 100 | Later | [entry](https://internal-agents.com/agents/bitrise-kolega) |
| Notion bug-triage | Route bug reports to tasks | 3 | 6 | 5 | 90 | Later | [entry](https://internal-agents.com/agents/notion-bug-triage) |
| Linear Agent | Triage rules on issue intake | 4 | 5 | 4 | 80 | Later | [entry](https://internal-agents.com/agents/linear-agent) |
| Sentry Junior | Open-source Slack agent we could run as is | 5 | 6 | 4 | 120 | Later | [entry](https://internal-agents.com/agents/sentry-junior) |
| Stripe Minions | One-shot agents that open a PR | 5 | 5 | 3 | 75 | Later | [entry](https://internal-agents.com/agents/stripe-minions) |
| monday.com agents | Evaluation scores per agent | 5 | 5 | 3 | 75 | Later | [entry](https://internal-agents.com/agents/monday-sphera-atlas-morphex) |
| OpenAI software factory | Risk-based review routing | 5 | 4 | 2 | 40 | Later | [entry](https://internal-agents.com/agents/openai-software-factory) |
| Data agents (Datako, DataExplorer, Qubot) | Not our problem: they query company data | 2 | 8 | 3 | 48 | Later | [entry](https://internal-agents.com/agents/doordash-dataexplorer): selects tables, writes SQL |

The three P0 rows are in `gel run` ([lib/judge.mjs](../lib/judge.mjs)): repeated findings are dropped, repeats of one message are collapsed after three, and a guard that crashes fails closed.

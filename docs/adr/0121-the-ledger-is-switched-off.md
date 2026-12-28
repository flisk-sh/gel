# 0121. The ledger is switched off

Date: 2026-12-28. Status: accepted, the owner said yes on 2026-12-28.

## Context

The ledger (ADR 0053) has been live since 25 December. From the logs of its job up to the evening of 27 December (UTC): it cancelled no run, started no late
job, and wrote one comment to a stalled chat (gel#713), with no visible effect for about three hours. On 26 December it read the account's daily share of
storage rows, so no Durable Object of the account started until midnight UTC (fixed in gel#726 and gel#731).

## Decision

Switch it off and keep the code.

- Nothing starts `ledger.yml`: its triggers and the heartbeat's start are gone.
- `OFF = "1"` in `ledger/wrangler.toml`: https://gel.flisk.si/ledger says that it is off, everything sent to it is refused, and nothing is read or stored.
- The schedule watchdog no longer asks whether it is alive.

The merge job, its own watch (ADR 0052) and `ledger/chance.mjs`, which the merge job uses (ADR 0056), work as before.

## Consequences

- No status page, no list of drafts that say nothing, no table of merges that did not wait for their checks, and no comment to a stalled chat.
- Nobody checks the agent rules `drafts-say-why` and `checks-end-before-merge`. The policy file says so in a change of its own, which only the owner merges.
- To turn it on again: revert the pull request that added this file.

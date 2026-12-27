# 0094. A new outside repository starts in report mode

Date: 2026-12-27. Status: accepted by the owner on 2026-12-27.

## Context

`gel init` wrote `"mode": "block"` for every repository. In a try on 16 repositories outside Flisk, many would have been blocked on the first day.
A new user who is stopped before seeing what the checks do is likely to remove the tool.

## Decision

In a repository with no house, `gel init` writes `"mode": "report"`. It lists only the checks that cannot judge a bare checkout, so changing `"mode"` to `"block"` turns blocking on.
The workflow it writes, and the one `rollout.mjs` opens there, follows the `v1` tag: nobody bumps an outsider's pin, and the pinned template was 34 releases old.
`--mode block` and `--strict` still block from the start. A repository of a house starts in `block` mode, as before.

## Alternatives

- Keep `block`. New users are stopped by findings they did not ask about.
- Write every check as `"report"`. The level of a listed check wins over the mode, so turning blocking on would mean editing every line.

## Consequences

An outside repository is not protected by `gel init` until somebody turns blocking on. Repositories that already have `docs/gel.json` do not change.
Without any `docs/gel.json`, the safety checks that block by default still block.

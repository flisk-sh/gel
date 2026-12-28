# 0107. A new check finds the mistake it was made for

Date: 2026-12-28. Status: accepted, as step 4 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

A check proves itself on cases that its author wrote by hand. They show that it finds what the author had in mind, not that it finds the mistake that happened. By [ADR 0106](0106-a-mistake-seen-twice-goes-on-the-fix-list.md) an agent now writes checks from old fixes, so the real code is at hand.

Tried on two checks and seven fixes on 2026-12-28:

| Check | Fixes | Before | After |
| --- | --- | --- | --- |
| `unread-page` | [chat#1221](https://github.com/flisk-sh/chat/pull/1221), [flisk-cli#1412](https://github.com/flisk-sh/flisk-cli/pull/1412) | 1 and 3 findings | none |
| `js-regex-backtracking` | five in chat | findings in all five | gone from 5 files in three of them, fewer in a fourth, the same in the fifth |

So the second check knows most of the slow patterns that were fixed by hand, not all.

## Decision

- The card of a new check has `replay`: the address of a fix, the commit before it, the commit after it, and the files.
- `gel replay` reads those files at both commits. The check has to find something before and nothing after. It runs in the CI of this repository, next to `gel selftest`.
- `gel selftest` fails when a new check has no `replay`. Three sorts need none: the checks from before today, one for a risk (a leaked key, open access, lost data), because that need not have happened, and one that reads only the pull request.
- The two checks above have theirs.

## Alternatives

- **Inside `gel selftest`, as ADR 0102 said.** Then `selftest` needs the network, also for a stranger who runs it on a plane.
- **Copy the old files into `cases.json`.** They are up to thousands of lines, and other people's code would lie in our repository.
- **Try the whole repository at both commits.** Slower, and old findings elsewhere hide the answer.

## Consequences

- A mistake has to be fixed once before a check for it comes in.
- CI here needs raw.githubusercontent.com. A read is tried three times; after that the job fails and does not say "fine".
- A repository that is deleted or made private cannot be read any more. Then its entry is replaced by another fix.

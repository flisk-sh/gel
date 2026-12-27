# 0075. A new rule is tried in two repositories first

Date: 2026-12-27. Status: accepted. The owner picked it from the list of what 2026-12-26 taught.

## Context

A new fixer went to every repository with a finding, up to ten open pull requests at once. On 2026-12-26 `file-url-path` opened ten in one
day. A reviewer found the same kind of gap in one repository after the other: built files left behind, imports out of order, a `#` in a folder's name.
Each was read, answered and repaired by hand.

## Decision

- A fixer is on trial until its fixes merged **as GEL opened them** in two repositories (`firstTry`, ADR 0074).
- On trial it has at most two pull requests open, and a rejected one keeps its place. When the rule is repaired, the loop builds the rejected
  one again; when somebody finishes it by hand, the next repository takes the place.
- When GitHub does not say what happened so far, the fixer counts as on trial.
- `--repo` names one repository by hand and is not held back.

## Alternatives

- A list of proven fixers in the code: somebody has to remember to change it, and nothing says when.
- Try it on copies only: a copy has no reviewer, and the reviewer found what the checks did not.
- Stop a rule after a bad week too: a proven rule that turns bad shows in the fix report. Add it when it happens.

## Consequences

- A good rule reaches all repositories a few hours later: the loop runs four times a day, and two merges come first.
- A rule that finds work in one repository only stays on trial. Nothing is lost, since there is no third to wait.
- A fixer whose pull requests wait for the owner stays on trial until two are read.

# What GEL does not automate, and why

Date: 2026-12-23. Status: proposed. The owner can reopen any line; the reason says what would have to change.

## Context

A list of 15 ideas for unattended work was checked against the code and the org's repositories. Most were built the same day
(ADR 0024 to 0034). The rest keep coming back as suggestions, so the reasons for leaving them are written down.

## Decision

GEL does not:

- **Release other repositories by itself.** `auto-release.yml` releases GEL only. A published package or tag cannot be taken
  back by one revert, which is the rule for unattended work. Reopen it per repository, with an ADR there.
- **Clean up old baselines in a job of its own.** Of 85 baseline entries in the org, 12 in 2 repositories are higher than
  today's count. Reopen it when that is over 50.
- **Write guard labels for itself.** A guard is promoted on labelled findings. If GEL labelled a finding real because its own
  fixer changed it, it would grade its own work.
- **Label issues and pull requests by words in the title.** Nothing in the merge or issue jobs reads such a label.
- **Remove or redirect dead links.** The bench read 21 dead-link findings and 16 were not real.
- **Resolve or strip conflict markers in a guard's fixer.** No repository had the finding, and picking a side is a guess.
  Conflicts between branches have their own job (`pr-conflicts.yml`).
- **Remind people of old "experimental" labels.** `status-declared` already asks for a status; its age says nothing about whether
  it is still true.

## Alternatives

- Build them all: each is one more scheduled job that uses API calls and CI minutes and can fail.
- Leave the reasons in a chat: the next session proposes the same list again.

## Consequences

- These stay a person's or an agent's work on request.
- The numbers are from one day. Whoever reopens a line measures it again first.

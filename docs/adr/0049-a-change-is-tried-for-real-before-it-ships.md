# 0049. A change is tried for real before it ships

Date: 2026-12-24. Status: accepted (the owner asked for a system, not another fix: "How to prevent so you won't be doing zero testing?").

## Context

An agent gave the lessons of learn.flisk.si a computer (flisk-sh/learn#192, #193). An hour later the owner pressed Run and got "That computer has stopped". What let it through:

1. **The pull request said it was not tried.** Its description had the line `- [ ] Not tried on a real Fleet computer`. Every check was green, so it merged. No rule read that line.
2. **The browser tests ran nowhere.** learn had 18 Playwright tests, a script and a README section about them. No workflow ran them.
3. **They ran against a computer that only pretended**, and always answered well. A computer that stops after an hour is normal, and no test had one.
4. **The agent could not have tried it.** Fleet gives a key only to a person who clicks in its Console.

`tests-with-change` was satisfied: test files had changed. `change-verified` passed, because learn never turned it on.

## Decision

1. **`said-untested`**: a pull request that changes product code and says in its own description that something was not tried does not pass. A draft passes. So does a line that names its follow-up, `tracked in #12`, because then somebody will meet it again.
2. **`browser-tests-run`**: a Playwright suite that no workflow runs on a pull request is a finding.
3. **The third cause is a rule for whoever writes the stand-in**, not a guard: a stand-in for a service also fails the way that service does. learn has the example (`LEARN_DEV_SHELL` in `scripts/dev.mjs`: real shells, and a test that takes one away).
4. **The fourth is Fleet's**: an agent gets access by itself. It has its own ADR in flisk-sh/fleet. When that works, a job tries the first lesson on a real computer.
5. Both guards arrive as `"report"` ([0001](0001-new-checks-ship-as-report-guards.md)), and are turned to `"block"` in learn and fleet first.

## Alternatives

- **A skill or an instruction, "test before you say done".** Rejected as the main answer. The agent had such instructions, and wrote down honestly that it had not followed them. Text is advice; a check is not. AGENTS.md already points at the principle.
- **A hook that stops an agent's session.** It works in one tool on one machine. The pull request is the one place every agent passes.
- **A model that judges whether the testing was enough.** Costs money for each pull request, and the text it reads is written by the one it judges.
- **Turn `change-verified` on everywhere.** Good, and separate: it runs a project's own tests, which here would all have passed.

## Consequences

- **An agent can learn to leave the line out.** That is the weak point: the guard acts on honesty. It is why the second guard and the job in item 4 matter more, since neither asks the author. If admissions disappear while bugs do not, take this guard out.
- "tracked in" can be written with an issue that nobody reads. It is at least visible.
- The words are matched in English only.

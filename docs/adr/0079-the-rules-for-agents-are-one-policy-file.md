# 0079. The rules for agents are one policy file

Date: 2026-12-27. Status: proposed. The owner chose this design on 2026-12-27; accepted when the owner merges it.

## Context

Several projects work for one owner, each with its own agents. The rules between them (who messages whom, which model does which job, what goes live
without a question) were in the private notes of one project. The others got them by message. So nobody could see which rules hold today, review a
change to one, or tell a rule that something checks from one that is only a wish.

## Decision

Four parts, each with one owner:

| Part | Where | What it holds |
| --- | --- | --- |
| Decision | This ADR | Why, and what can't be enforced |
| Policy | `templates/shared/agent-policy/agent-policy.jsonc` | The rules, with a version |
| Delivery | The `direct-agents` skill in flisk-sh/flisk-skills | A marked copy, by the way shared files already travel (ADR 0014) |
| Control | GEL's CI, the merge job and the ledger | What each rule names under `control` |

1. **CI checks the file** (`lib/agent-policy.mjs`, in the required check `selftest`): its schema, that each control it names exists, that the list of what always asks the owner lost
   nothing, that projects have no route to each other, that nothing private is in it, and that a change came with a new version.
2. **Only the owner merges a change to it.** The merge job lands every green pull request of an agent. Without this, an agent could widen its own limits that way.
   The same holds for the schema, the checker and its test. The test is red when the merge job loses this rule, so that takes the owner too.
3. **Each rule says what controls it**, and `none` is an answer.
4. **Product repositories are not touched.** Their `AGENTS.md` is about their code and is read by every tool and contributor. These rules are about how one owner works.

## What can and can't be enforced

| Rule | Control |
| --- | --- |
| Work that waits is a draft | The merge job leaves drafts alone. Nothing notices a pull request that should have been a draft |
| A draft says what it waits for | The ledger lists those that don't, in public repositories |
| Checks end before a merge | Required checks block it. The ledger shows each merge that did not wait, by public repository and not by project |
| Only the owner changes the policy | The merge job skips it. An agent that merges by hand with the owner's account is not stopped |
| One coordinator, news only, buttons, a yes only from the owner | None. It happens in chats, where GitHub and the ledger can't look |
| **The model for each job** | **None** |

**GitHub can't make a project use a model.** The place that can is Claude's own project settings: [one model for new threads and one for the main chat](https://code.claude.com/docs/en/claude-projects), read on
2026-12-27. That is by project and not by job, so "messages on a small model, work on the project's model" is still up to the agent: it gives the message to a
thread or a helper on the small model.

**The ledger can't report it today.** A chat tells it five fields (ADR 0055), and the model is not one of them. Claude Code does give the model to some
[hooks](https://code.claude.com/docs/en/hooks) since version 2.1.345, so a sixth field is possible. It would send more about each chat than the owner said yes to and needs a newly
packed plugin, so it is a decision of its own and not part of this one.

## Alternatives

- **`CLAUDE.md` or `AGENTS.md` in every repository.** Ties each product to one way of working, and a change means a pull request in each.
- **The skill as the source.** A skill is prose for an agent. CI can't check it, and the general advice in it is for anyone, not only for this owner.
- **The skill reads the policy from the web.** Always current, but then an agent takes orders from a page at run time, which the guard `directory-policy` flags in others.
- **A guard in every repository.** It could only look for the file, not see whether a rule is kept.
- **A JSON Schema library.** GEL has no dependencies. The checker covers the keywords in use and throws on any other.

## Consequences

- A project follows the policy only where the skill is loaded. Cloud threads load skills that are enabled for the owner's Claude account or that a project's repository carries, so the owner has to
  enable the skill once. GitHub can't do that.
- A change reaches the copy with the next pin bump, within about six hours, and an account's copy of the skill only when it is updated there.
- A project that cannot read the file keeps its old habits, and nothing says so.
- The yes behind "goes live alone" is the owner's. The file records it and does not give it: deleting the file would not give agents more freedom, and editing it needs the owner.

# 0040. Fewer jobs, and none that stops unseen

Date: 2026-12-23. Status: accepted. The owner asked for a decision that covers all four problems below.

## Context

On 2026-12-23 the automation got in its own way:

1. **Two green pull requests broke main together.** #581 removed `bump-pins.yml`, #587 listed it in the job register. Each was tested
   on a main without the other. Every later pull request in gel was red until #585 repaired it.
2. **Three decisions got the number 0036.** Sessions that work at the same time each take the next free number. (Two were renumbered the same evening.)
3. **GEL silenced its own check.** #573 let `gel/batch` past `tests-with-change`, and reviewers found what the check had said
   (ADR 0037).
4. **Fourteen claude.ai cloud tasks were gone.** The last sign of the ones we could date is from 2026-12-21. They had repaired red
   default branches and stuck pull requests. Ten repositories were red. Scoop users stayed on Flisk 1.4.86 while 1.4.90 was out.
   Nobody noticed until someone asked. Who or what deleted them is not known.

## Decision

1. **In gel, a green `claude/*` pull request merges only when it was tested on today's main.** The merge job brings one that is behind
   up to date and waits for its checks, one at a time.
2. **An ADR number is used once.** A test fails a second one. The five old pairs keep their names, because links point at them.
3. **A new exemption from `tests-with-change` needs an ADR** (`adr_required` in `docs/gel.json`).
4. **Two cloud tasks, every 6 hours, instead of fourteen, most of them hourly:** "Flisk: unstick our own PRs" and "Flisk: fix red default
   branches". Issues and contributors' pull requests wait for the owner to ask. That is a choice: they need judgement, and hourly runs
   used the owner's Claude limit whether or not there was work.
5. **A cloud task that stops raises an issue.** Each task writes a file to the branch `cloud-tasks` when it starts. The morning list
   job, which runs anyway, raises "GEL loop stopped" when the newest file is older than four intervals, and closes it later.

No new workflow is added.

## Alternatives

- **GitHub's "require branches to be up to date".** It says the same as point 1 for every pull request, but then people and bots have to
  press "update" on each one after every merge.
- **A merge queue.** It fits, but needs every workflow to run on `merge_group`. Worth it if point 1 proves too slow.
- **Renumber the old ADRs.** Rejected: code, pull requests and other repositories link to them.
- **Restore all fourteen tasks.** Rejected: most of the work is done by GEL's rules, and the rest is not urgent every hour.
- **Ask claude.ai for the list of tasks.** GEL would need a key to the owner's account.

## Consequences

- A pull request in gel can take one more round of checks before it merges, and longer when several are ready.
- Someone who merges by hand is not held by point 1.
- A stopped task is noticed after one to two days, not at once. A task that runs and does nothing useful is not noticed.
- Issues and contributors' pull requests can wait long. The morning list shows the ones that are ready for review.

# 0132. What Ranker finds goes into the awesome lists by itself, after a check

Date: 2026-12-29. Status: accepted. Changed 2026-12-30: the judge is Flisk Inference, not Claude. The owner: GEL gets no Anthropic key.

## Context

The owner asked for "a proper mechanism of auto merge" for new things Ranker sees. Ranker notices new repositories by itself. The awesome lists only take stars from it and hide what it blocked; a new entry is added by hand. In Ranker's catalog of 2026-12-29 (3049 repositories), 132 recommended agent repositories are not in the agents list, 43 of them gaining 100 stars a week or more. Sorting by Ranker's kind alone is not good enough: apps that are no agents, and a hacking tool, sit among the candidates.

## Decision

```
Ranker catalog.json
        |
        v
[1] find      daily job in gel, per list: the kinds it takes, state "recommended",
        |     not listed, not declined, most stars this week first, at most 3 a day
        v
[2] facts     no model: not a fork or archived, has a licence, a commit in 6 months
        v
[3] judge     Flisk Inference reads the README against the list's "What we accept"
        |
        +-- yes    --> branch gel/found      --> pull request --> checks --> merge job --> live
        +-- unsure --> branch gel/found-ask  --> draft, "Waits for: the owner"
        +-- no     --> nothing is added; the reason is kept, so it is not asked again
```

- **One pull request per list, not per entry.** A run adds to the open `gel/found` pull request, or opens a new one. It carries the new `docs/<list>/*.json` files and says why each one passed. The list's own job writes its README after the merge.
- **The merge job merges it.** `gel/found` joins `ORG_JOBS`: only GEL's accounts may have pushed, every check must pass, and a draft or the `hold` label keeps it open ([ADR 0006](0006-a-job-merges-green-agent-pull-requests.md), [ADR 0014](0014-pin-bumps-merge-on-the-required-check-alone.md)). `gel/found-ask` does not join.
- **The judge is GEL's usual model.** `flisk-wolf-chat` on inference.flisk.si, with the org secret `FLISK_INFERENCE_KEY`, as the other jobs that ask a model. It reads the first 12,000 characters of a README. `flisk-wolf` is not used: it is given the Flisk config rules before every prompt.
- **A README is a stranger's text.** The model gets no tools and no secrets, and answers in a fixed shape. The job checks that shape: a short name, one sentence with no links, and `site` and `repo` taken from Ranker's catalog, never from the README. No list's code runs in this job.
- **Saying no lasts.** A repository that was ever in one of these pull requests is not proposed again, also after it was removed or the draft was closed. What the model turns down is kept in the list's `docs/declined.json`.
- **A failed judge adds nothing.** No key, an error or an answer in the wrong shape means the repository waits for the next run. An answer that cannot be read is asked for once more first. The job is red when the service fails, or when not one answer could be read.
- **Which lists.** They are named in `lib/found.mjs`, with the Ranker kinds each takes, so no list's code has to run. Agents and apps first. Skills and developer tools after they use `listing-template`. MCP servers after that, and games not until the owner says so.
- **Start dry.** For the first week the job opens only drafts. The owner reads them, then the drafts are switched off.

## Alternatives

- **Add all that Ranker recommends.** No model and no delay, but the candidates above show what would get in.
- **Claude with an Anthropic key.** A stronger judge, but it costs money for each call, and the owner refused it.
- **A claude.ai cloud task judges.** A stronger judge with no key, but it shares the owner's Claude limit and stops with it ([ADR 0069](0069-a-cloud-task-that-misses-two-runs-is-a-fault.md)). Take this if the week of drafts shows that the small model judges badly.
- **A person merges every entry.** Safe, and the lists fall behind, which is the problem today.
- **A job in each list repository.** Every list would need the model key, and a fix would be made several times.

## Consequences

- A wrong entry can be live before anyone looks. Removing it is one deleted file.
- What an agent can touch (`touches`) is written from its README, so it can be wrong where the README is.
- Each candidate takes one model call, or two, at most 3 per list per day, out of the daily limit of the key.
- A small model judges worse than a large one. The week of drafts is where that shows.
- Pull requests by people outside are handled as before.
- This does not change whose `claude/*` pull requests merge by themselves.

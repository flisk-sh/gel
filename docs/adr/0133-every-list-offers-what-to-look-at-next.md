# 0133. Every list offers what to look at next

Status: accepted, 2026-12-30. The owner asked for a GEL rule that everything we list suggests what to look at next, with no autofix.

## Context

Ranker shows three alternatives when a visitor rests on a product ([awesome-github-repos 0012](https://github.com/flisk-sh/awesome-github-repos/blob/main/docs/adr/0012-three-alternatives-on-hover.md)), and the lists show three similar entries ([listing-template 0002](https://github.com/flisk-sh/listing-template/blob/main/docs/adr/0002-a-readme-button-and-three-similar-on-hover.md)). Both were added by hand, list by list, and nothing makes the next list have them. They are built in four ways: the kit's `similar()`, a `data-similar` attribute, a box drawn by script, and Ranker's `competitors()`.

## Decision

1. A new check, `similar-picks`, in the Flisk house. A repository is a list when its README is headed "Awesome ..." or starts "A list of ...", and it has a site.
2. It passes when code of the site works out or draws similar entries, in any of those ways. Otherwise it is one finding.
3. It reports and never blocks, and it has no fixer. No repository turns red, also one with `"mode": "block"`, so it can arrive before the last list has its picks.

## Alternatives

- **Open every live list and count the picks of each entry.** It would prove "every entry", but needs a browser, and each list draws them differently. Left for the Site watch if a list ships with empty entries.
- **One data file per list that names the picks of every entry.** No list keeps one, and most picks are worked out at build time.
- **Fail the build of the template when an entry has no picks.** It covers only the lists on the kit.

## Consequences

- The check sees that a list offers others, not that each entry got one. An entry that is like no other can still show none, as ADR 0012 of Ranker decided.
- A list that offers them in a new way is reported until the way is added to `PICKS`.
- A list whose README is headed otherwise is not checked.

# 0087. How a repository gets its house, and what a stranger no longer gets

Date: 2026-12-27. Status: accepted, as step 4 of [ADR 0082](0082-guards-are-split-into-core-and-house.md), part 1.

## Context

ADR 0082 splits the guards into Core and House and leaves open what happens to a repository outside Flisk that already runs one of our eleven. Seven of those look at any
repository, such as `ice-score` and `north-star`, so a stranger may have set one up. `docs/gel.json` can also be long: `gel init` wrote every name into it.

## Decision

- `house/<name>/` holds the checks of a house and `house.json`: its `owners`, what it blocks by default (`block`), and its values (`settings`, any key of `docs/gel.json`). The repository's own
  file wins over the values.
- The house is `"house"` in `docs/gel.json`, else the one whose owners include the owner of the repository. `"none"` takes none. An unknown name stops the run.
- **A house check that a repository names, runs there too**, in `"guards"`, `"enforce"` or a CI input. So nobody loses a guard they set up, and a stranger may borrow one of ours.
- `legal-pages` blocks by default only in the Flisk house, as ADR 0082 chose. In a repository of a stranger with no settings it reports.
- `pinned-actions` blocks by default only in the Flisk house too. The owner chose this on 2026-12-27: of 16 public repositories outside Flisk 11 were stopped on their first day, 9 of them by an action used by tag, and 8
  are without it. A repository turns it back with `"enforce": ["pinned-actions"]`, the `block` input, or `"block"` in the `config` input. ADR 0082 keeps blocking by default for a leaked key, an open token or a broken file.
- The own hosts of `third-party-hosts` are now `"own_hosts"`, and a copy of a file is known by the owner of the repository instead of by `flisk-sh`.
- In `flisk-sh` every level stays as it was. A test compares them.

## Alternatives

- **Off outside the house, whatever the file says.** Simpler to explain, and it switches off a guard somebody chose, without a word.
- **Ask every repository for a `"house"` line.** Nothing is guessed, and some two hundred repositories need a pull request to stay as they are.

## Consequences

- A stranger with no settings, or with `"mode": "block"` and no list, stops getting our eleven.
- A copy of a Flisk repository under another owner is a stranger. It gets the house back with one line.
- GEL on a computer reads the owner from the `origin` of the checkout. Without one it runs Core.

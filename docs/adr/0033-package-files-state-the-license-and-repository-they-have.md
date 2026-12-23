# Package files state the license and repository they already have

Date: 2026-12-23. Status: accepted. Follows ADR 0024 and records this fixer's own values.

## Context

`package-metadata` failed in 66 of 127 org repos with 835 findings and had no fixer. Of the four fields it asks for, two are
facts already in the repository: the license is in the LICENSE file, and the address is where the package lives. The other two,
`engines` and `description`, are choices.

## Decision

- A `package-metadata` fixer writes only `license` and `repository`, only where they are absent.
- The license comes from the title of the single licence file at the root (MIT, Apache-2.0, ISC, BSD). A package with a licence
  file closer to it is left. The GNU licences are left: their title does not say "only" or "or later".
- Templates, starters, examples, fixtures and vendored code are left. In a repository people copy (`template`, `starter` or
  `example` in its name) no `repository` is written, because it would be wrong in the copy.
- The result must read as the same JSON plus the new keys, or nothing is written.
- It merges its own pull requests. A dry run on all 127 repos on this day: 44 of 66 improved, 835 findings became 480, no
  other guard rose, and a second run changed nothing.

## Alternatives

- Write `engines` too, from the CI's Node version: it says what CI uses, not what the package supports, and it can break installs.
- Have a model write descriptions: not repeatable (ADR 0002).
- Lower the guard for private packages: their license is still what a scanner reads.

## Consequences

- About half of the findings stay, nearly all `engines`.
- One pull request in `flisk-erp-system` touches over 100 files. Reverting its one commit undoes it.
- A repository that changes its license has to change these fields too. The guard reports the mismatch.

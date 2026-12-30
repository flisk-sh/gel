# 0131. GEL moves a page to its one address

Date: 2026-12-30. Status: accepted. The owner asked that GEL fixes all of the glossary by itself, page addresses too.

## Context

The shared glossary gives one address to each kind of page, and lists the old ones (flisk-sh/.github ADR 0019). The sites were renamed by hand on 2026-12-29 and 30. Nothing stopped a new page from taking an old address again.

## Decision

- **Part of `mixed-words`, not a new check.** The table is a part of the glossary, and the guard and fixer read the same file.
- **A route only gains an address.** `path === '/logout'` becomes `path === '/auth/signout' || path === '/logout'`. No old link can break.
- **The site's own links use the new one**, and so do its tests. A test written by GEL holds both addresses ([ADR 0037](0037-a-change-to-what-a-visitor-gets-brings-its-test.md)).
- **All of one address, or none of it.** A list of routes, a config file such as `wrangler.toml` or `_redirects`, a shared kit that builds the address in another way, or a use as another service's path: GEL can't read these by rule. The pull request names the place.
- **Only an address without a note.** `/tokens` or `/new` mean something else on some site, so a person moves them.
- **It merges itself on green checks**, under the same trial and repository checks as the words ([ADR 0129](0129-gel-changes-the-words-a-person-reads.md)).

## Alternatives

- **A written guide for the cloud fixer**, as for red checks. It reaches the harder cases, but a model would change sign-in and sign-out with nobody reading.
- **Redirect instead of a second route.** A redirect loses the body of a sign-out request.

## Consequences

- Tried on the code from before the hand renames: it moves sign-out on founder, grow, games and the list of GitHub repositories as the hand-made changes did. It leaves ship, partners, learn and jobs whole for a person.
- A new address that is served in a way GEL does not read, such as by a `switch`, is not seen.

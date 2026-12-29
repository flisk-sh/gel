# The site watch asks for a header of the site's own

Date: 2026-12-29. Status: accepted (the owner asked for GEL to find and fix it). Extends [ADR 0042](0042-the-site-watch-checks-the-shared-header.md).

## Context

On 2026-12-29 the owner found sites whose header was a list of all products. Every check was green: the shared bar was there and showed the site's name. But the bar is not the site's header. Most sites have a second row with their own name and links, and ten had none. On an eleventh the bar covered it. Thirteen had no footer that leads to the privacy page, because the `site-chrome` guard asks for the footer only on a page that also has no bar.

## Decision

1. **`Site watch` looks for the site's own part on each front page:** two things to press right under the bar, or a `header`, `nav` or `aside` with one, or a side menu, and a footer or a link to the privacy page. An app that fills the window needs no footer.
2. **The repair is in flisk-sh/flisk.si**, so the line goes to that repository: a site listed in `bar.heads` or `bar.foots` of its catalog gets the shared part from the bar, with no change to the site (its ADR 0011).
3. **The existing loop fixes and merges it.** The line starts with "for visitors, ", so it takes its turn after what is broken and does not make a repository red.
4. A page with `gel:no-site-chrome` and a template stay out, as in ADR 0042.

## Alternatives

- **A guard on the source.** Rejected: a header can be a `div`, a component or drawn by a script. Only the open page tells.
- **Add the shared part to every page that lacks it, with no list.** Rejected: a wrong guess gives a site two headers.

## Consequences

- A new site without a header is found within 6 hours, then waits for a fixer's turn.
- Sites behind a bot check are not judged, as before.

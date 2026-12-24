# The site watch checks the shared header

Date: 2026-12-24. Status: accepted (the owner asked for GEL to find and fix it). Extends [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md) and [ADR 0030](0030-every-flisk-page-carries-the-shared-header.md).

## Context

On 2026-12-24 the owner found sixteen live addresses with a small header that showed no name. The `site-chrome` guard was green on them: it reads whether a page has the script tag, not what the bar shows. The bar now takes the name from the catalog in flisk-sh/flisk.si (its ADR 0003), so a new site that is not in the catalog gets the small header again.

backtogreen.flisk.si had no header at all. Its page is in `docs/`, a folder the guard skips.

## Decision

1. **`Site watch` looks at the header of every page it opens.** The small header without a name is a problem on any page. No header is a problem on a front page.
2. **The small header is flisk.si's to fix**, because the missing catalog entry is there. A missing header belongs to the site's own repository. The text of the problem says what to add.
3. **The owner of a host is read from a Wrangler config or a GitHub Pages `CNAME`** before any homepage. Dozens of repositories name flisk.si as their homepage, and a fault of the shared bar went to the first of them, `live-preview`, where nobody could fix it.
4. **The existing loop fixes and merges it.** `red-defaults` lists the problem, the cloud fixers open the pull request, and the merge job merges it once its checks are green.
5. **A page that serves `gel:no-site-chrome` is left alone**, and so is a redirect to another host. So is the front page of a template repository: people copy it for a site of their own.

The first run opened 120 pages and found three: mcp.flisk.sh with the small header, which a scan by hand had missed, backtogreen.flisk.si with none, and template-launch.flisk.si, which rule 5 now covers.

## Alternatives

- **A guard that demands `data-product` in each repository.** Rejected: it copies facts the catalog holds, and it does not see what a visitor sees.
- **Write the catalog entry by rule.** Rejected: the sentence and the icon need a choice.
- **Report a missing header on inner pages.** Rejected for now: some are bare for a reason given only in their source, for example the report form on Pages.

## Consequences

- A wrong header can stay live for up to 6 hours, then until a fixer's turn.
- Sites behind a Cloudflare challenge are not judged, as before.
- An inner page in a folder the guard skips can still have no header.

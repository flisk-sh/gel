# 0030. Every Flisk page carries the shared header

Date: 2026-12-23. Status: accepted by the owner on 2026-12-23. Point 3 is narrowed by [ADR 0037](0037-a-change-to-what-a-visitor-gets-brings-its-test.md).

## Context

The shared bar (`https://flisk.si/assets/bar.js`) is how a visitor moves between Flisk sites, but each page had to remember to load it.
On 2026-12-23 whole sites (account, login, connectors, the portals, the small checkers) and inner pages had none. The owner asked GEL to
fix them all at once and to stop it happening again.

## Decision

1. **Every page of a Flisk site loads the bar.** A page with no bar and no `<footer>` of its own gets `footer.js` too; an app shell
   (an empty `#root` or `#app`) gets the bar only.
2. **The guard `site-chrome` blocks** (in `DEFAULT_BLOCK`; a bump never turns it down to "report"). It reads pages in `.html` files and
   in code that holds a `<!doctype html>` page. Repos that are not Flisk sites are not touched.
3. **The batch producer `site-chrome` fixes**, in the same `gel/batch` pull request as the pin that brings the guard. It opens a
   Content-Security-Policy it can read whole for exactly the sources the bar needs, and names the ones it cannot.
4. **A bare page says why**: `gel:no-site-chrome <reason>`. Pages that are someone else's (a visitor's site, a published page), frames,
   redirects and pages that promise no scripts stay bare; the producer writes the reason for the ones known today. It also leaves
   the Content-Security-Policy of a file that carries the reason as it is.
5. **Flisk Platform is the one site without the bar** (added 2026-12-25). Its own menu does the bar's work, and the bar of every other site
   leads there (flisk-sh/platform ADR 0017, flisk-sh/flisk.si ADR 0004). Its `index.html` carries the reason, as in point 4.

## Alternatives

- **Report only.** Rejected: the owner asked for pages that cannot ship without the header.
- **Check the live sites instead of the source.** Rejected as the only check: it finds the miss after it shipped. Site watch (ADR 0026) can add it.
- **Inject the bar at the edge.** Rejected: HTMLRewriter runs a Worker on every request, against ADR 0019.

## Consequences

- A new generator of other people's pages is reported until it says why it is bare.
- The bar brings Flisk Analytics with it on a site that has none.

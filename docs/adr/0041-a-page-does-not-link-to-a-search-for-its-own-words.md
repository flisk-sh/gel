# 0041. A page does not link to a search for its own words

Was 0038 for an hour, a number another ADR took at the same time.

Date: 2026-12-23. Status: accepted (the owner asked GEL to find and fix this in every repository, not only in videos).

## Context

On 2026-12-23 `flisk-videos` ran 28,758 times against 197 on a quiet day, and the account ended the day near 95,000 of its 100,000
Worker requests (flisk-sh/gel#545, ADR 0019). A scraper on rented proxy networks walked one loop: a watch page links to a search for
the video's title ("More like this"), and that search lists twenty more watch pages. It never runs out of links.

GEL did not see it. `crawl-trap` reads robots.txt, and videos already disallowed `/?` and `/watch`: this scraper ignores robots.txt.
The fix in flisk-sh/videos#44 was written by hand, as the ones on tools and translate were on Dec 22.

## Decision

1. **A new guard, `crawl-loop`,** reports a link in a Worker's page that leads to the site's own search with words taken from the

Date: 2026-12-23. Status: accepted (the owner asked GEL to find and fix this in every repository, not only in videos).

## Context

On 2026-12-23 `flisk-videos` ran 28,758 times against 197 on a quiet day, and the account ended the day near 95,000 of its 100,000
Worker requests (flisk-sh/gel#545, ADR 0019). A scraper on rented proxy networks walked one loop: a watch page links to a search for
the video's title ("More like this"), and that search lists twenty more watch pages. It never runs out of links.

GEL did not see it. `crawl-trap` reads robots.txt, and videos already disallowed `/?` and `/watch`: this scraper ignores robots.txt.
The fix in flisk-sh/videos#44 was written by hand, as the ones on tools and translate were on Dec 22.

## Decision

1. **A new guard, `crawl-loop`,** reports a link in a Worker's page that leads to the site's own search with words taken from the
   page (a title, a tag, a topic), written in place or through a name defined with such an address. A link that repeats the
   visitor's own search (`q`), or searches for a fixed word, is not reported: it leads to one search, not to a new one per page.
2. **It reports** (ADR 0001). It is a finding about cost, and a rule that reads source text can be wrong.
3. **A fixer makes each reported link a form button** that leads to the same address (`gel fix crawl-loop`, and the nightly loop).
   A person gets the same page from a click; a crawler that follows links gets nothing to follow. The pull request merges on green
   checks, like the other fixers that change code.
4. **The fix brings its test** (ADR 0037): `crawl-loop.test.*` beside the repository's nearest test, in that test's runner.
5. **A link that is bounded on purpose says so**: `gel:crawl-loop-ok <reason>` on its line or the line above.

## Alternatives

- **A firewall rule.** ADR 0019 puts it last: this scraper changes address every few requests and sends full browser headers.
- **Extend `crawl-trap`.** Rejected: that guard is about what robots.txt invites, and its fixer edits robots.txt. Different cause, different fix.
- **Report every link to a search.** Rejected: tabs, filters and pages of the visitor's own search are bounded for one search, and
  turning all of them into buttons changes how many pages look for little gain.
- **A model rewrites the page.** Rejected for the reason in ADR 0029: the pull request merges unread.

## Consequences

- The button is unstyled and wraps a `<span>` that keeps the link's attributes. A style rule written for `a` elements no longer
  applies to it, `rel` and `target` are dropped, and a policy without `'unsafe-inline'` for styles shows a plain button. The pull
  request says so.
- A test of the repository that expects the old link fails. The pull request then stays open and the stuck alarm names it.
- Filters of a catalog with no search word (the tools crawler of Dec 22) are not covered.
- The helper is added to each file that needs it, not shared through `templates/shared`.

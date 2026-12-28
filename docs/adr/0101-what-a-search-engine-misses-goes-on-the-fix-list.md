# 0101. What a search engine misses goes on the fix list

Date: 2026-12-28. Status: accepted. The owner asked to improve search results and to have GEL do it for every site by itself. Builds on [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md) and [ADR 0066](0066-gel-checks-every-live-sitemap-and-writes-the-missing-ones.md).

## Context

On 2026-12-28 a plain Google search for "flisk" showed neither flisk.si nor flisk.sh in its first 30 results. Of 56 live sites, many front pages had no `og:image`, or a title without "Flisk", and some had no description or canonical link. The guard `seo-meta` reads HTML files, and most sites build their pages in a Worker.

## Decision

1. The `Site watch` judges the front page of each Flisk site as the browser drew it: a `<title>` that names Flisk, a meta description, a canonical link to its own address, `<html lang>`, `og:image`. A `noindex` page, a redirect to another host, a sign-in and a template are left alone.
2. One line a site goes on the fix list, and the cloud fixer repairs the code that makes the page.
3. Nothing is broken, so these lines come after what is. They have one place of the four in a run, and the places that red checks leave.

## Alternatives

- **Write the tags by rule.** It works for a static file and not for a page a Worker builds, and a description needs words.
- **Judge every page of the sitemaps.** About 5,000 pages, against a limit of 100,000 Worker requests a day. The front page comes first.

## Consequences

- With one sure place a run and four runs a day, about 40 sites take up to about ten days, less when little is red.
- A canonical link set by a script passes, because Google runs scripts.
- Tags do not make a new name rank. Links from other sites do, and those are not code.

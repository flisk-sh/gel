# 0066. GEL checks every live sitemap and writes the missing ones

Date: 2026-12-26. Status: accepted. The owner asked that GEL repairs the sitemap of flisk.si and of every other site by itself.

## Context

On 2026-12-26 https://flisk.si/sitemap.xml listed 686 addresses. 667 were on 47 other hosts, copied from a list that somebody refreshes by hand, and some
were install scripts and data files. Of 35 other sites we could read, 11 had no sitemap; two of those answered `/sitemap.xml` with their front page.

GEL had one check, `site-files`: is there a sitemap file in the repository? It sees only static sites, says nothing about what the file lists, and repairs nothing.
Most of our sites build the sitemap in a Worker, so reading the repository cannot tell what a crawler gets.

## Decision

1. **The `Site watch` reads the live sitemap** of each site that is not broken, in the run it already makes every 6 hours (`lib/sitemap.mjs`). A sitemap is wrong when it lists another
   host, a file, an address twice, a page that is gone or says `noindex`, or is styled with XSL, which Chrome removed. Three listed pages are opened per run, others each time, and one that was reported is opened again until it works.
2. **What is wrong in a sitemap a repository makes goes on the fix list** of `Red default branches`, as every other problem of a live site (ADR 0026). The cloud fixer repairs the code that makes it.
3. **A missing sitemap is written by rule**, by the `sitemap` producer of `Batch org changes`. The watch opens the pages the front page links to (at most 50) and keeps those that answer 200,
   may be indexed, are allowed by robots.txt and are their own canonical address. The producer puts them in the folder the site serves, names the file in robots.txt and brings a test (ADR 0037).
4. **The list GEL wrote follows the site.** A comment in the file marks it. New pages go in and dead ones out. Without the comment the file is a person's, and GEL leaves it.
5. **Where no rule can place the file, the site goes on the fix list**, with the reason: no Wrangler file at the root, several domains on one Worker, a Worker that takes every path.
6. **No `lastmod`.** Google uses it only when it is right, and the time of a build is not the time a page changed.
7. **Doubt changes nothing**: a bot check, a sign-in, a limit or a server error. A site that is `noindex` or closed in robots.txt needs no sitemap.

flisk.si names the sitemap of every product in its robots.txt, from its catalog. [A sitemap line may name another host](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec), so
a crawler also finds the sitemap of a site whose own robots.txt GEL cannot edit.

## Amended 2026-12-26: flisk.si and flisk.sh list every site

The owner wants to open one address and find every site we built, and saw 14 pages of flisk.si. So these two sitemaps, and no others, list the other
sites too: the front page of each live site, then the pages of its own sitemap. [Google takes that](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) where one owner holds every site in Search Console.

What failed before was the copying by hand. Now the watch writes every live site with its pages to `flisk-sites.json` on the `site-watch` branch, and the `every-site` producer puts it in both
repositories: at once when a site comes or goes, else when 25 pages changed, because each change is a deploy. A site that cannot be read keeps what is listed. A front page that says `noindex`, a sign-in site and a template are left out.

## Alternatives

- **A guard on pull requests.** It cannot run the Worker that makes the sitemap, and nobody changes a file when a page dies.
- **A sitemap index on flisk.si** that names each site's sitemap. It misses the sites without one, cannot name pages.flisk.si, whose sitemap is an index itself, and shows a person no sites.
- **Edit the code of a Worker to answer `/sitemap.xml`.** A static file needs no route and costs no Worker request.
- **A job of its own.** ADR 0040 cut their number, and the watch already knows the sites, their repositories and their links.

## Consequences

- About 200 more requests a run, four runs a day: under 1% of the daily limit (ADR 0019).
- From a missing sitemap to a merged one takes up to about 12 hours: one watch, one batch.
- GEL lists what the front page links to. A page that is only reachable from another page is not in the list GEL writes.
- A sitemap makes pages easy to find. It does not make Google index them.
- A site the watch cannot read, today tools.flisk.si, is not checked.

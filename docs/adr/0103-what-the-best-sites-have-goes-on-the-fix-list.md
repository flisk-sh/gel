# 0103. What the best sites have goes on the fix list

Date: 2026-12-28. Status: accepted. The owner asked to find what the top products have and the others lack, and to have GEL add it by itself. Builds on [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md), [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md) (its step 5) and [ADR 0101](0101-what-a-search-engine-misses-goes-on-the-fix-list.md).

## Context

On 2026-12-28 the front page, sitemap, robots.txt, llms.txt, privacy page and a wrong address of 56 live products were read. 44 with a visitor count that could be read are compared. Three products are nearest to gold: flisk.sh, ranker.flisk.si and flisk.si. "The rest" are 23 products with few visitors or with builds that break.

| | Top 3 | Next 18 | The rest, 23 |
| --- | --- | --- | --- |
| A wrong address leads to a page with a link | 100% | 78% | 39% |
| A wrong address answers 200, as if it existed | 0% | 6% | 17% |
| Words in the HTML the server sends (middle value) | 2,307 | 623 | 232 |
| Pages in the sitemap (middle value) | 4,916 | 5 | 2 |
| `og:image` | 100% | 72% | 57% |
| A page in more than one language | 100% | 61% | 35% |

Three products prove no cause: flisk.sh and flisk.si are also the addresses people know. So a difference became a check only when it is a fault by itself, a program can see it, and one repair is right.

## Decision

The `Site watch` looks at three more things on the front page of each Flisk site (`lib/best-sites.mjs`):

1. **A wrong address** answers 404 and shows a page with a way back.
2. **The front page fits a phone.** The watch looked at 1280 pixels only; now it also opens the page at 390, and the page may not move sideways.
3. **The HTML the server sends has at least 50 words.** Who reads without scripts, as many AI crawlers do, otherwise gets an empty page.

What is missing is one "Live site" line a site, "for visitors, it lacks what our best sites have". The cloud fixer repairs it with a test. These lines share the place of the search tags, after what is broken, and a site with both gets both repaired at once.

**The rule from now on, in the owner's words: promote things from gold to what is not gold.** When a product rises to the top, it is compared with the rest again. Each difference that passes the three questions above gets an ADR and a check here; the others go in the table below with the reason.

They are not guards, so they use nothing of the limit of 100 checks ([ADR 0082](0082-guards-are-split-into-core-and-house.md)), and they cannot turn a pull request red.

## Not a check, and why

| Difference | Why not |
| --- | --- |
| `og:image`, title, canonical link | ADR 0101 has them |
| Number of pages | A rule would fill sites with pages nobody asked for |
| Languages | Each one is a promise to keep up; the owner chooses |
| Visits are counted | About 10 products load no counter. The [privacy page](https://flisk.si/privacy) says of some that they run no analytics, so a fixer may not add it: the owner decides |

## First run

On all live sites on 2026-12-28, report only: 24 of the front pages lack something. 17 have a wrong address with no way back, 5 answer 200 to one, 8 send almost no text (6 sites lack two of these), and none moves sideways on a phone. The three top products lack nothing.

## Consequences

- One more tab and one more plain request a site, four times a day.
- The place for these lines is one of four in a run, so all sites take days, not hours.
- A page that hides its overflow (`overflow-x: hidden`) passes, though something may be cut off there.
- To take it back: remove the block "What our best sites have" from `scripts/site-watch.mjs`.

# 0130. A page opens with the cursor in its main box

Date: 2026-12-29. Status: accepted. The owner asked that main inputs have autofocus, on `/submit` and Grow among others, and that GEL adds it by itself from now on.

## Context

Many Flisk pages are there for one box: paste a link, search, ask. On 2026-12-29, 27 repositories had such a page that opened without the cursor in it, so every visitor had to click before typing. They were repaired by hand, each with a test. Nothing would have kept the next page from the same mistake.

## Decision

- **`main-input-autofocus` reads the source.** It finds the first field after the `<h1>` in HTML files and in the strings that JavaScript and TypeScript build pages from. It reports, and blocks nothing.
- **Only the box right under the title.** Focus on a box further down makes the page jump there, which is worse than a click. So nothing but a little text may stand between the two, and a page gets one focus at most.
- **`gel fix main-input-autofocus` adds the word and a test.** It merges itself on green checks, after the repository's own build and tests passed with it ([ADR 0076](0076-a-code-fix-runs-the-repositorys-own-checks-before-it-opens.md)).
- **The `Site watch` looks at the live front pages.** A React page has its title in one file and its box in another, so the source does not show it. At phone width the page must have the cursor in its main box, if all of that box is on the first screen. A missing one is part of the site's line on the fix list ([ADR 0103](0103-what-the-best-sites-have-goes-on-the-fix-list.md)), and the cloud fixer repairs it.
- **`data-autofocus="off"` on a box keeps it as it is.** Both checks read it. It is needed where a page is not there for its first box.

## Alternatives

- **Every page with an input.** Filters low on a page, newsletter boxes and forms that delete an account would take the cursor.
- **A shared script that focuses the first input.** It would run on every page, after the visitor may have clicked somewhere else already.
- **Only the live check.** It sees front pages, and `/submit` is not one.

## Consequences

- On a phone some browsers open the keyboard with the page. Email and password boxes are left out for that reason.
- A screen reader starts at the box and skips the title. The box needs a label, which `html-a11y-basics` asks for.
- Tried on the public repositories as they were before the repair: 14 places, all of them main boxes, and 5 places afterwards in repositories that were not part of the repair.
- React pages other than front pages, such as Ship's `/new`, are not looked at.

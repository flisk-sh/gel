# 0097. The side menu of a site is judged by its rows and by its states

Date: 2026-12-27. Status: accepted by the owner on 2026-12-27, with the recommended [choices](#choices): build steps 1 to 5. Builds on [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md), [0030](0030-every-flisk-page-carries-the-shared-header.md) and [0082](0082-guards-are-split-into-core-and-house.md).

## Context

The owner asked for GEL rules and automatic fixes for the sidebar, as there are for the header and the footer, and said why it is harder: the
sidebar is dynamic and different on every site.

The header is one script. A page has it or not, so [`site-chrome`](../../house/flisk/site-chrome/index.mjs) looks for one line of text and adds it. A side
menu has three parts, and only the first is like that.

| Part | What it is | Same on every site? | Can the source say if it is right? |
| --- | --- | --- | --- |
| **Frame** | Search, the site switch, the account, folding, the phone drawer | Yes: `kit/` of flisk-sh/portal-template | Yes, it is a copy |
| **Rows** | Names, pictures, addresses, order | No, and it should not be | Mostly: the rows are data |
| **States** | Signed out, no project, one, many, a very long name, folded, on a phone | The site decides while it runs | No, only a browser can |

### What we found

Seven sites use the shared menu: Platform, Business, Ship, Trends, Ads (flisk-sh/partners), Search and Grow. On 2026-12-27 each was built from its
default branch and opened in Chrome with made-up answers in place of its API: signed out, and signed in with twelve projects, also folded and on a phone.
The live sites refuse a browser from where this was written, so the pictures are of the same code and not of the live address.

![The menus of the seven sites, next to each other](0097-menus.png)

| # | Found | Where | Seen in |
| --- | --- | --- | --- |
| 1 | The site has no color picture next to its name, but a black one, 8 px further left | Trends, Ads | source, browser |
| 2 | Rows with a grey line icon where the other sites have a color picture | Ads (5 rows), Ship ("Name requests") | source, browser |
| 3 | One word, two pictures: "Deploy" is a boat on Platform and a page on Ship | Platform, Ship | source |
| 4 | One word, two pictures: "Example plan" | Business, Grow | browser: Grow takes the word from its translations |
| 5 | The same link to learn.flisk.si is "Learn" on two sites and "Help" on one | Platform, Ship, Trends | source |
| 6 | No Privacy and no Terms in the account menu | Grow | source |
| 7 | The words of the menu start at three places: rows at 48 px, the account at 44, "Add a project" at 40 | the kit, so every site | browser |
| 8 | On a phone a row is 36 px high and the account 32. Apple asks for 44 | the kit, so every site | browser |

What already works: all seven copies of the kit are the same, no picture is missing from flisk.si, at most one row is lit, a very long name is
cut with dots, and nothing sticks out of the menu, in every state we opened.

Three things follow:

- **The frame needs no new rule.** The `portal-kit` producer compares every file with the template every 6 hours and puts it back.
- **Rows can be checked and often repaired without a browser** (1, 2, 3, 5, 6).
- **The faults that all sites share are only seen in a browser** (7, 8), and one fix in the template repairs seven sites.

## Decision

**A menu may differ in what it says, never in how it behaves.** GEL does not compare a menu with a picture of the right one. It checks a few sentences that have to be true for any menu.

### 1. `menu-rows`: a check that reads the source

House, in the guard `flisk-site`, starts as `report`. It applies to a folder with `kit/KIT`. It reads the rows as data from `portal.config.tsx`, `defineThings` and `useLive`.

| It reports | Fixed by itself? |
| --- | --- |
| The site has no picture next to its name | Yes, when flisk.si has a picture with the site's name (Trends). Ads needs one drawn first |
| A first-level row with an icon and no picture | Yes, when its word is in the word list. Otherwise it is reported with the pictures there are |
| A picture that flisk.si does not have | No |
| A word with another picture than in the word list | Yes |
| Privacy or Terms missing from the account menu | Yes |
| The link to learn.flisk.si under another name than "Learn" | Yes |
| A row to an address that has no screen, also in the parts the kit does not check itself | No: only a person knows where it should go |
| Over 8 rows in one group, or a name over 24 characters | No: what to leave out is a design choice |

The **word list** is in `house/flisk/house.json`: word, picture. It holds only words that two sites use. It starts with Home, Deploy, Projects and
Example plan. A word that one site uses is that site's own business.

A row GEL cannot read, because its name is put together while the site runs, is counted and named as **not read**. It is never a pass. In Grow that is nearly all of them, and part 2 sees those.

A site says why it is different in the file: `gel:menu-ok <reason>`.

### 2. `Menu watch`: a job that opens every menu in all its states

It builds each site that has `kit/KIT`, opens it in Chrome with made-up answers and without network, and asks the questions below. It is what we did by hand for this ADR; one set of answers was enough to draw all seven menus. On Platform, Ship and Ads the page next to the menu failed on those answers, so each site needs a few answers of its own before a script error can count.

- **States:** signed out; signed in with no project, one, twelve; a name of 52 characters; a failed deploy that needs the person. **Shapes:** wide, folded, phone.
- **It fails on:**
  - no menu at all, or a script error in it
  - more than one lit row, or a lit row that is not the open page
  - a picture that does not load
  - words cut off without dots, or anything that sticks out of the menu
  - first-level words that do not start in one line
  - on a phone, a row under 44 px; elsewhere, a button under 24 px
  - a menu that a keyboard or a screen reader cannot use: a button with no name, a drawer that Escape does not close
  - rows that change their order between two states
- **Who gets the finding.** The same fault on every site is the template's: one line, not seven. A fault on some sites is theirs.
- **It runs** once a day, and on a pull request that changes `kit/` in the template, before the change goes to seven sites.
- **It is safe to run.** Building a site runs its code, so that step has no token and no secrets, as in `scripts/flisk-files-collect.mjs`.

### 3. Fixing

| Fault | Way |
| --- | --- |
| A row with one right answer (the "Yes" above) | A new producer `menu` of `Batch org changes`, with a test in the same commit ([ADR 0037](0037-a-change-to-what-a-visitor-gets-brings-its-test.md)). First in two sites only ([ADR 0075](0075-a-new-rule-is-tried-in-two-repositories-first.md)) |
| Anything `Menu watch` finds | On the list of the cloud fixer, as for `Site watch`. It opens a pull request in the template or in the site, and `Menu watch` has to be green on it |
| A choice (what to leave out, a new picture) | Only reported |

### 4. What is left alone

- **Pages without a side menu.** The public pages of Chat, Fleet and Host have none, and that is right. No rule asks for one.
- **What a cabinet keeps of its own.** Host, Fleet and Inference are not made from the template. Their signed-in cabinets get the menu from one script ([flisk.si#247](https://github.com/flisk-sh/flisk.si/pull/247)). The owner asked for them on 2026-12-27, so they are in from the start: `menu-rows` reads the rows a cabinet gives that script and names a cabinet that does not ask for it, and `Menu watch` opens them signed in. Their own columns and public pages stay as they are. Chat is an app with a column of its own, not a cabinet.
- **Taste.** Which rows a site has, and their order, stays with the site.

### The order

One pull request each. Impact × confidence × ease, each 1 to 10. The scores are estimates.

| Step | Phase | I | C | E | ICE | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1. `menu-rows`, reports only | P0 | 7 | 9 | 8 | 504 | A first reader, written for this ADR, found 1, 2 and 3 |
| 2. The two faults in the template (7, 8) | P0 | 7 | 9 | 7 | 441 | [What we found](#what-we-found) |
| 3. `Menu watch`, once a day | P0 | 9 | 8 | 5 | 360 | Seven sites opened by hand for this ADR |
| 4. The `menu` producer | P1 | 7 | 8 | 6 | 336 | The rows are data; it needs step 1 |
| 5. `Menu watch` before a kit change goes out | P1 | 8 | 7 | 5 | 280 | A kit change reaches seven sites by itself |
| 6. The script menu in signed-in cabinets | P0 | 6 | 5 | 4 | 120 | Asked for by the owner on 2026-12-27: the source part goes with step 1, the browser part with step 3, once flisk.si#247 is merged |

**Way in and budget** (ADR 0082). A site without its picture, and rows without one, were each found in two repositories. The Flisk house goes from 11 to 12 of 20 checks. `Menu watch` is a job, not a check.

## Choices

Each can be changed later.

| Choice | Recommended | Instead |
| --- | --- | --- |
| The picture for "Deploy" | The boat, as on Platform. "Projects" on Ship then takes the stack, as in the template | The page with an arrow, as on Ship |
| Height of a row on a phone | 44 px | 36 px, as today: more rows on the screen, easier to miss |
| Level | Report. Blocking is a later decision, once a month went by without a false finding | Block at once, as `site-chrome` does |

## Alternatives

- **One picture of the right menu, and compare.** It is how a header can be tested. Here every new project, row or name would be a difference, so it would always be red and soon be ignored.
- **One fixed menu for every site.** Easy to test, and wrong: Trends has no projects, Search has no "Deploy".
- **Only read the source.** Cheap, and it misses 4, 7 and 8, and nearly all of Grow.
- **Open the live sites and no stand-in answers.** Without a sign-in GEL sees only the signed-out menu, the one state that is easy.
- **Let a model look at screenshots.** It could judge taste, and gives another answer each time. A finding has to be the same twice.
- **A check that the kit was not edited.** Ads and Grow lack the test that the other five have. The producer undoes an edit within 6 hours, and no copy differs today.

## Consequences

- A new site made from the template is covered on its first day, with nobody adding it to a list.
- The menu's behaviour is written down once, as sentences that a machine asks, not in the memory of whoever built it.
- `Menu watch` builds seven sites a day. Building and opening all of them took a few minutes here.
- When Astryx, the library under the kit, renames the parts of its menu, `Menu watch` finds no menu and says so. That is loud, and it is not a fault of the sites.
- The reader of rows knows how our portals write them. A portal that writes them in another way shows up as "not read".

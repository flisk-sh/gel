# 0099. A signed-in cabinet has the side menu too, and its rows are judged the same way

Date: 2026-12-27. Status: accepted by the owner on 2026-12-27, who said that Host, Inference and Fleet were missing. Extends [ADR 0097](0097-a-menu-is-judged-by-its-rows-and-by-its-states.md), whose step 6 this brings forward.

## Context

Host, Fleet and Inference are not made from the portal template, so [ADR 0097](0097-a-menu-is-judged-by-its-rows-and-by-its-states.md) left their menus for later. The owner had chosen one script that draws the menu on every such site ([flisk.si#247](https://github.com/flisk-sh/flisk.si/pull/247)). A page asks for it with `window.fliskMenu = { rows, folded }`. Inference asks for it already; Host and Fleet have a pull request for it.

Two limits stay from the owner's earlier words: the public pages of Chat, Fleet and Host do not change, and nobody has to sign in.

## Decision

1. **`menu-rows` reads the script menu too.** The rows in `window.fliskMenu` get the same checks as the rows of a portal: a picture, the right one, a name that fits, no more than eight.
2. **A cabinet that does not ask for the menu is reported.** A cabinet is a page whose own code calls it `cabinetPage`, with a column that has the sign-out in it. Chat keeps its app in such a column and is not a cabinet. A public page is never reported.
3. **`Menu watch` opens these cabinets signed in**, wide, folded and on a phone, and one of them signed out, where there must be no menu. It asks two things more, because the script takes room from a page that was made without it: does the menu lie over a control of the page, and does it make the page wider than the screen.
4. **The words, pictures and names come from the house**, in one new key, `site_menu`: `words` (a name and its picture) and `pictures` (what flisk.si has). A check cannot read another repository.

It reports only.

| Step | Phase | I | C | E | ICE | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1. The rows of the script menu, and a cabinet without it | P0 | 7 | 9 | 7 | 441 | On today's code it names Host and Fleet, and nothing on Inference and Chat |
| 2. The three cabinets in `Menu watch` | P0 | 8 | 8 | 6 | 384 | All three opened from their source; it found that the menu on Host and Fleet is headed "Overview" and "API keys" |

## Alternatives

- **Wait until the script is live.** It would be judged after people see it.
- **A list of the sites that need the menu.** A new cabinet would be forgotten, and the list would be wrong within a month.
- **Ask every site with a sign-in for the menu.** It would flag Chat, which is an app with a column of its own.

## Consequences

- The picture list in `house/flisk/house.json` has to follow flisk.si: a new picture there is "unknown" here until it is added.
- A cabinet that is drawn in the browser and does not ask for the menu is not named by the source check. `Menu watch` sees the ones it knows.

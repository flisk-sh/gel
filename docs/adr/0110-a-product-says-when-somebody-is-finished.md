# 0110. A product says when somebody is finished

Date: 2026-12-28. Status: accepted, as step 2 of [ADR 0102](0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md). The owner asked for all of its steps.

## Context

Gold asks that people finish what they came for, and no product counted that. ADR 0102 wanted one new event for each. But Flisk Analytics already keeps the links people follow to another site and the buttons that have a name, so for many products the answer is there and nobody asked for it.

## Decision

`docs/gel.json` names what counts, with `*` for any text:

```json
"finished": { "what": "Opened a product they found", "click": ["github.com/*"] }
```

- `click` is the address of a followed link, `event` the name of a button or of a `window.flisk("name")` call, and `page` the path of a page where the thing itself happens, such as `/play/*` for a game. A person counts once a day, whichever they did.
- GEL copies it into `site-health.json` ([ADR 0104](0104-gel-says-what-holds-up-and-analytics-works-out-the-level.md)). Flisk Analytics counts it for gold: somebody finished in each of the four weeks.
- The numbers stay in Flisk Analytics. Public is only what counts, not how often.

The first three, because they are nearest to gold:

| Product | Finished |
| --- | --- |
| flisk.sh | copied the command that installs or connects Flisk |
| ranker.flisk.si | opened a product on GitHub |
| flisk.si | went on to one of our products, or asked something |

## Alternatives

- **A new event with the same name everywhere.** Three changes to pages, and no numbers for the weeks before.
- **One list for all products here.** The people who change a page would not see that its button is counted.
- **Time on the page.** Somebody who is lost stays long too.

## Consequences

- A copied command is not yet a running one. It is the last thing the site can see.
- A button that gets another name is no longer counted, and the product loses gold after two weeks. The page says what is missing.
- Who changes `finished` can make it too easy. It is in the history of the file.
- **`page` came on the same day.** On games.flisk.si people play on a page of the site, so there is no link and no button to count. It is not for a page that only describes something.

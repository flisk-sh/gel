# 0124. Somebody who finished is offered one next step

Date: 2026-12-29. Status: accepted. The owner asked for it. Adds to [ADR 0114](0114-every-product-chases-its-next-stage.md).

## Context

A product says what finished is ([ADR 0110](0110-a-product-says-when-somebody-is-finished.md)). After that the page often ends, and the visitor leaves. The idea came from Citable: under a report, one button offers the next thing its owner wants, a launch on Voto so that people find the site too. It is expected to keep more visitors going. Nothing is measured yet.

## Decision

- A product that names `finished` also names `next` in `docs/gel.json`, in the same form: `what`, and `click`, `event` or `page`. It is the **one** step offered to somebody who finished, on this product or on another one of ours.
- `chase-next` names it while it is missing. It only reports, and the cloud fixer's list does not get it: which step fits a product is a choice, not a repair.
- The step is shown after the result, never before it and never in its way.

```json
"next": { "what": "Launched the site on Voto", "click": ["voto.flisk.si/claim*"] }
```

## How we know it works

Count how many who finished take the step. The bounce rate stays "one page view" of one site: a step to another product does not lower this site's bounce rate, and is not reported as if it did. A step on the same site does.

## Alternatives

- **Several suggestions.** More to choose from, and each gets fewer clicks. One product, one next thing.
- **A check of the page for a button.** GEL cannot tell from outside what comes after finishing, because the result often appears only after somebody used the page.
- **Block a pull request.** Most products do not name the step yet.

## Consequences

- Every live product that names `finished` hears on its next pull request that it names no `next`, until it does.
- Flisk Analytics sees one more line under what a product still lacks.

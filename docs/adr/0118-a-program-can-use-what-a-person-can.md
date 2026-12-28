# A program can use what a person can

Status: accepted, December 28, 2026, by the owner on a card ("Yes, rule and GEL check"). The rule for people and agents is in
[flisk-sh/.github's product principles](https://github.com/flisk-sh/.github/blob/main/docs/PRODUCT.md#principles); the shape of an API is
[platform ADR 0022](https://github.com/flisk-sh/platform/blob/main/docs/adr/0022-every-product-has-an-api.md).

## Context

On 2026-12-28 an agent that wanted to set up ads on [partners.flisk.si](https://github.com/flisk-sh/partners/blob/2296b0c7caa51fe1596a36e560d465c1d51a162b/worker/index.js)
had to ask the owner to do it on screen: its calls take changes only from its own pages. The rule that every product has an API stood in one
repository's ADR, so agents working elsewhere never read it, and `api-spec` judges only code that routes an API.

## Decision

- **A new house check, `program-access`.** A Worker with its own address under one of our hosts has an OpenAPI description, in a file or
  made in code, or `docs/gel.json` says why not: `"api": { "none": "why" }`. It only reports.
- **The principles block GEL writes into every `AGENTS.md` says the rule**, so an agent reads it before it builds.

| Option | Impact | Confidence | Ease | ICE | |
|---|---|---|---|---|---|
| Rule in the shared principles and a check that reports | 8 | 6 | 8 | 384 | Chosen |
| The written rule alone | 5 | 6 | 9 | 270 | Nothing notices a product that skips it |

## Alternatives

- **Ask each repository to declare its API.** Every repository would be red on the first day, those with a description too.
- **Check the live address.** A pull request does not change what is live, and a site that is down would turn a check red (ADR 0092).

## Consequences

- A description that nobody serves passes. `gel api <address>` looks at the live one.
- That the product is in `@flisk-sh/sdk` is not checked here: Platform's own test fails when a description it lists has no part in the SDK.
- Sites with no API show one finding until somebody adds a description or writes the reason.

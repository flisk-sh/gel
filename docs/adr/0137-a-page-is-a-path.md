# 0137. A page is a path, not a query

Date: 2026-12-31. Status: accepted. The owner asked for routing to be in the glossary, with rules and automatic fixes.

## Context

The shared glossary now says every page has its own path, and `?section=`, `?tab=` and `?view=` never name a page (flisk-sh/.github ADR 0024). Inference, Fleet, Host and Chat moved their pages to paths on 2026-12-31.

## Decision

- **Part of `mixed-words`**, like the address table (ADR 0131). It holds only while the glossary states the rule.
- **The check reports a page named by a query** in a repository's own code. `?page=` is not looked at: it mostly pages through a list.
- **The fixer changes links to the Flisk sites that moved**, such as `inference.flisk.si/?section=keys` to `inference.flisk.si/keys`. A test changes only for a link the program had, so a test of a redirect keeps the old address.
- **A site's own routes are moved by a person.** Turning a query router into paths changes how a site is served, and no rule can do that safely.
- **A form that posts under a section's own path is not a page** (added 2027-01-02). Host and Fleet moved their pages and kept `POST /console/keys` behind `path.startsWith("/console/")`; moving that address broke the route (#891, #892).

## Consequences

- A new site that moves is added to `MOVED` in `lib/page-address.mjs`.

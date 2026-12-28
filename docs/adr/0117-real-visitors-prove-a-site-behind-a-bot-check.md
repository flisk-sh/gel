# Real visitors prove a site behind a bot check

Status: accepted, December 28, 2026. Follows [ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md) and [ADR 0114](0114-every-product-chases-its-next-stage.md).

Some sites answer the Site watch with a bot check. GEL could say nothing about them, so their products were "not known if it holds up" for good and could not climb.

- **GEL does not try to get past the check.** It is there on purpose.
- **A site that answered with a bot check, with a green default branch and few red runs, has `behind: true`** in `site-health.json`.
- **Flisk Analytics takes it as holding up when real people were seen in the last 7 days.** Its counter runs as a script of the page, so a count means a browser loaded the site.

## Consequences

- This proves less than a look: a page that loads and is wrong still counts. Its errors reach Flisk Traces as for any site.

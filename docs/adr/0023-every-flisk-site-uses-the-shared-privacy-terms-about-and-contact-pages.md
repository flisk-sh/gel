# 0023. Every Flisk site uses the shared privacy, terms, about and contact pages

Date: 2026-12-23. Status: accepted by the owner on 2026-12-23. Not legal advice: a lawyer has not reviewed it.

## Context

[ADR 0020](0020-every-site-meets-one-legal-baseline.md) rule 2 gave each product its own privacy page beside one shared notice, and
[ADR 0021](0021-the-privacy-page-says-what-it-could-not-read-and-is-served-as-a-static-file.md) generated that page from the code and
served it from every repo. On 2026-12-23 that meant dozens of pages that differed in wording, font and age; some were stale, some were
404, and every change to a rule needed a pull request in every repo. The owner: we cannot maintain hundreds of pages.

## Decision

1. **One copy.** `https://flisk.si/privacy/`, `/terms/`, `/about/` and `/contact/`, kept in flisk-sh/flisk.si. No other Flisk site has
   its own version of these pages.
2. **Every Flisk site links them** by full address, and its old `/privacy`, `/terms`, `/about` and `/contact` redirect there with a
   `_redirects` file, which Cloudflare applies before files and without running the Worker.
3. **What one product keeps is a section of the shared notice** ("What each product keeps"). A product that starts to keep something new
   changes that section in the same work. `PRIVACY.md` in a repo stays as the facts GEL reads from its code, the input for that
   section; no site serves it.
4. **GEL does it.** The guard `shared-legal-pages` reports a site's own page or a link to it (ADR 0001, report first). The batch
   producer `shared-pages` rewrites the links, adds the redirects and deletes the pages GEL generated. It replaces `privacy-served`,
   which is removed. `privacy-page` counts a link to the shared notice as a page.
5. A **Flisk site** is one that loads the shared bar, footer, stylesheet or analytics. Repos of other people that use GEL are not touched.

This replaces rules 2 of ADR 0020 and the "Served as a static file" decision of ADR 0021.

## Alternatives

- **Keep a page per product, generated.** Rejected: that is what failed.
- **Fetch the shared text into each site at build or run time.** Rejected: still a page per site, plus a dependency.
- **A generic notice without product sections.** Rejected: it would not be true. A notice has to say what is kept and who receives it.

## Consequences

- The shared notice is only as true as its product sections. Nothing checks them against the code yet; a guard that compares each repo's
  `PRIVACY.md` with its section is the next step if they drift.
- A person-written page stays in its repo until someone moves its facts into the shared notice; the redirect already hides it.
- A Worker that runs before its assets (`run_worker_first`) is listed in the pull request and needs its own redirect.
- Sites on GitHub Pages get new links but no redirect.

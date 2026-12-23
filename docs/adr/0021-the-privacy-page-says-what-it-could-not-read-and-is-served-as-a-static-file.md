# 0021. The privacy page says what it could not read, and is served as a static file

Date: 2026-12-22. Status: accepted; serving a page from each repo is replaced by [ADR 0023](0023-every-flisk-site-uses-the-shared-privacy-terms-about-and-contact-pages.md). Not legal advice: a lawyer has not reviewed it.

## Context

[ADR 0020](0020-every-site-meets-one-legal-baseline.md) rule 1 says a privacy page is written from the code and that a fact GEL cannot read is said to be unread, never "not found".
Two things were wrong on 2026-12-22.

1. The generated `PRIVACY.md` said "What is stored: Not found in the code" for chat, founder, grow and host, though each has a `schema.sql` with 16, 14, 9 and 4 tables.
   `collectFacts` read tables only from `migrations/*.sql`. A schema at the root, in `db/` or inside the code was never opened. The page then read as if nothing was stored.
   It also knew nothing of KV, R2 and Durable Object bindings, or of `localStorage`, `sessionStorage` and IndexedDB.
2. The page was a file in the repository. On 16 sites `/privacy` answered 404 (analytics, learn, founder, jobs, host, grow, maps, videos, translate, search, library, ranker, gardener, citable, inference, login). Chat was 404 too.
   A policy nobody can open is not a policy.

The cookie list once held `max-age` (a cache header read as a cookie). gel PR 501 fixed how names and lifetimes are read; a test now holds that a cache header is not a cookie.

## Decision

**What is read.** `collectFacts` reads: tables and columns from every `.sql` file outside tests and fixtures, and from `CREATE TABLE` in code; the names of D1, KV, R2, Durable Object and queue bindings in `wrangler`; the keys of `localStorage`, `sessionStorage` and IndexedDB, from code and HTML. Names only: no ids, no values.

**What is said when it cannot read.** A section with no facts never says "not found". It says what GEL looked at and that this does not show nothing is stored. A bound database with no readable tables says that it is bound and its contents are unread. A cookie with no lifetime says that GEL could not read how long it is kept.

**Bounded.** The code read is not trusted. Each file is read to 1,000,000 characters, SQL to 20,000 after a match, at most 200 tables. Names go in a `Map`, so a table called `toString` or `__proto__` is a name. Tests feed it long runs, unbalanced brackets and such names.

**Served as a static file.** `PRIVACY.md` is turned into `<assets folder>/privacy/index.html`, and a `[assets]` block is added to `wrangler.toml` when there is none. Cloudflare answers static assets without running the Worker, so the page does not count against the 100,000 daily Worker requests. It has no script, font or outside request, and links the shared terms at https://flisk.si/terms/.
The page is written by `gel fix privacy-page` together with `PRIVACY.md`, and by the batch producer `privacy-served`, which also serves a `PRIVACY.md` a person wrote (chat) and links `/privacy` from the one footer it can edit safely: an HTML file, or a template literal. Where it cannot, the PR body says so.
Pages without the `<!-- gel:privacy facts=... -->` marker are never touched or judged. A served page a person wrote is never replaced.

## Alternatives

- **A `/privacy` route in each Worker.** Rejected: it costs a Worker request per visit, and the router differs in every repo, so an org job cannot edit it safely.
- **Redirect every site to one page on flisk.si.** Rejected: each product's page lists what only that product stores.
- **Say "none" when nothing is found.** Rejected: that reads as a claim. GEL reads some places, not all.
- **A Markdown library.** Rejected: our own pages use headings, lists, tables, code and links. The small converter escapes everything and is bounded.

## Consequences

- Every generated page changes once (new facts, new wording), so each repo gets one regeneration PR.
- The guard reports a generated `PRIVACY.md` that nothing serves. It stays in report mode, as ADR 0020 says, until the repos pass.
- A Worker whose assets run first (`run_worker_first`), or whose config is JSON without an assets folder, is left alone and listed in the PR notes.
- A footer GEL cannot edit is a gap the owner or the repo's session closes by adding one link.
- The page text is still only what the code shows. It makes no claim to meet any law.

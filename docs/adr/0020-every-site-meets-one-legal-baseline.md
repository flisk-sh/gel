# 0020. Every site meets one legal baseline, written from what the code does

Date: 2026-12-22. Status: accepted; rule 2 replaced by [ADR 0023](0023-every-flisk-site-uses-the-shared-privacy-terms-about-and-contact-pages.md). Not legal advice: a lawyer has not reviewed it.

## Context

Flisk is many small public sites used from anywhere, so the privacy, content and AI laws of several places can apply at once.
Working each one out per site does not scale, and a policy copied from a template says things the code does not do.

| Law | When it matters here | What it asks of a small service |
| --- | --- | --- |
| GDPR (EU, and the UK version) | People in the EU or UK use a site | Say who runs it, what is kept, why, how long, who else gets it; answer requests; keep a record of processing; contracts with processors |
| ePrivacy Article 5(3) (EU) | Anything is stored on or read from a visitor's device, cookie or not | Consent, unless it is strictly necessary for what the person asked for |
| [AI Act Article 50](https://artificialintelligenceact.eu/article/50/) (EU), in force since 2026-08-02 | A person talks to an AI, or a site makes text, pictures, audio or video with one | Say it is an AI; mark generated media so that machines can read the mark |
| Digital Services Act (EU) | A site hosts what other people upload | A public contact point, rules in the terms, a way to report illegal content, reasons for a removal. Small companies are spared the platform duties, not these |
| DMCA section 512 (US) | The same | A named copyright agent on the site and in the Copyright Office directory, renewed every three years; act on notices; a repeat infringer rule |
| LGPD (Brazil) | People in Brazil use a site | Close to GDPR. A small operator needs no data protection officer but must offer a contact channel |
| ECA Digital, Law 15.211/2025 (Brazil), in force since 2026-03-17 | Children are likely to use a site, such as games | Protective defaults, no profiling of children for ads, age checks where content is not for them |
| CCPA (California) | A business passes [a threshold](https://www.cppa.ca.gov/regulations/cpi_adjustment.html): revenue over $26,625,000 ($28,488,750 from 2027), data of 100,000 Californians, or half its revenue from selling data | Not reached as far as we know. We still never sell or share data, and honour Global Privacy Control |
| Cyber Resilience Act (EU) | Software is supplied commercially | Report exploited holes and severe incidents within 24 hours, since 2026-09-11. Free software that earns nothing is outside; a paid licence can bring it in |
| ISO 27001, ISO 42001 | A customer asks | Voluntary. No certificate, so no claim |

Brazil's AI bill (PL 2338/2023) was still in Congress when last checked. Watch it.

The AI Act, DSA and CCPA rows were read from the text or the regulator. The rest come from law firm summaries, so check the source
before acting on a date or an amount.

## Decision

Every public Flisk site meets the strictest of these rules, for every visitor, wherever they are. No rule depends on guessing a
person's country.

1. **The page is true.** A site's privacy page is written from the code and lists every store, cookie, browser storage key, outside
   service and lifetime. A fact GEL cannot read is said to be unread, never "not found".
2. **One shared notice, one page per product.** flisk.si holds what is the same everywhere: who runs Flisk, people's rights, the
   services we use, terms, the copyright and illegal content contact. Each product links to it and adds only its own facts.
3. **Nothing on the device before it is needed.** A cookie or stored id is set when a person uses the feature that needs it, not on
   the first page load. So no site needs a consent banner. A feature that would need one is not built without its own ADR.
4. **No visitor address to others for looks.** Fonts, icons and scripts are served by us.
5. **Everything stored has an end date,** and a person can ask for it to be deleted.
6. **What a person types is theirs.** It goes only to the services needed to answer, and is not copied into alerts or chat rooms.
7. **AI says it is AI,** where the talk starts, and generated pictures, audio and video carry a machine-readable mark.
8. **Hosting others' content needs a way to report it,** with a contact that a person reads and a record of what was done.
9. **We claim only what we can show.** No "GDPR compliant", no "ISO", no badge.

## Considered options

- **A consent banner on every site.** Rejected: rule 3 removes the need, and a banner makes every visitor pay for our storage.
- **Different rules per country.** Rejected: it needs the person's location, more code and more ways to be wrong.
- **A bought policy generator.** Rejected: it does not read our code, so it drifts from what the sites do.
- **ISO 27001 now.** Rejected: it costs an audit each year and no customer has asked. The records above are most of its first step.

## Consequences

- GEL's `privacy-page` and `legal-pages` guards are where rules 1, 2 and 4 are checked. The other rules are checked in each repo's tests.
- Turning a guard from report to block waits until the repos pass it.
- Some things only the owner can do: name the legal operator, register the copyright agent, sign processor contracts, ask a lawyer.
- Re-read the table every six months, and when a site starts to charge money, host uploads or aim at children.

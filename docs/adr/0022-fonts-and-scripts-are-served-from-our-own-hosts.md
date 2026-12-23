# 0022. Fonts and scripts are served from our own hosts

Date: 2026-12-22. Status: accepted. Not legal advice: a lawyer has not reviewed it.

## Context

[ADR 0020](0020-every-site-meets-one-legal-baseline.md) rule 4: no visitor address goes to others just to draw a page. On 2026-12-22 pages loaded Google Fonts (flisk.sh, analytics, learn, host, maps, fleet, inference, ranker, search, videos, translate, library, brain), Fontshare (flisk.sh), unpkg (maps) and cdnjs (inference, bot). Each request tells that company the visitor's address and the page they are on. A German court fined a site for exactly the Google Fonts case in 2022 (LG München I, 3 O 17493/20).

Does a guard already cover it? `sri-integrity` (SonarCloud S5725) asks for an `integrity` hash on a remote tag and so *accepts* the load; it skips Google Fonts because its CSS has no fixed hash; it reads only `.html`. `worker-site-hygiene` counts Google font families for page weight. Neither asks for the load to go away, and neither reads a page held in a Worker's code string. So a new guard is needed, and it does not replace those two.

## Decision

1. **Guard `third-party-hosts`.** It reports, in `.html`, `.css` and the HTML/CSS in code strings, a stylesheet, preload, preconnect, script, `@import` or font `url()` from a host that is not flisk.si or flisk.sh. A host that must stay is listed in `docs/gel.json` under `third_party_hosts.allow` with a `reason`; an entry with no reason is a finding. It starts as `report`, and turns to `block` once the repos pass (ADR 0020, consequences).
2. **Fixer `gel fix third-party-hosts`**, run for the whole org by the batch producer of the same name on `gel/batch`.
   - *Google Fonts:* the CSS is fetched from the **same URL** the page used, so families, weights, styles, axes and `font-display` stay exactly as asked. Every font file in it is downloaded to `<assets>/fonts/`, and the licence of each family is fetched from github.com/google/fonts into `fonts/licenses/`. The page links the local `fonts-<hash>.css`.
   - *unpkg, cdnjs, jsDelivr with a pinned version:* the file goes to `<assets>/vendor/<name>-<version>/`, with the licence. A licence must be MIT, ISC, BSD, Apache-2.0, 0BSD, Unlicense, OFL, MPL-2.0 or UFL; any other, or one GEL cannot read, leaves the link as it was. A style that refers to further files is left too.
   - Preconnect and dns-prefetch hints to the old hosts are removed, and the hosts leave `style-src`, `font-src`, `script-src` and `default-src` of any CSP in the repo (`'self'` stays or is added). `connect-src` is not touched: a script may still call that host.
   - Static files are answered by Cloudflare without running the Worker, so none of this counts against the 100,000 daily Worker requests. A Worker without an `[assets]` block gets one, `./public`.
3. **Fontshare is not self-hosted.** The ITF Free Font License, version 2.0 (read 2026-12-22 at fontshare.com/licenses/itf-ffl), allows self-hosting for our own sites (section 01) but section 02 forbids distribution through "any ... repository ... publicly accessible servers" and any change to the files, subsetting and format conversion included. A font file committed to a public repo is such a copy, and most of our repos are public. The fixer stops for Fontshare and says so. Fontshare also offers some OFL families; GEL cannot tell from the CSS address which, so it does not guess. For flisk.sh the owner chose on 2026-12-23: **Flisk Sans replaces Satoshi** (point 5). Satoshi leaves flisk.sh; it is not copied anywhere and `api.fontshare.com` is not allow-listed.
5. **Flisk Sans replaces Satoshi, Mona Sans, Space Grotesk and DM Sans, and is not copied.** On 2026-12-23 the owner decided every Flisk site uses Flisk Sans (Akt under the SIL Open Font License, renamed, with a lighter weight scale), kept in flisk-sh/flisk-themes: see [its ADR 0001](https://github.com/flisk-sh/flisk-themes/blob/main/docs/adr/0001-flisk-sans-is-the-one-typeface.md). No site carries a copy of the files. One stylesheet, `https://flisk.si/assets/fonts/flisk-sans.css`, holds the `@font-face` rules, each pointing at the file in flisk-themes at a pinned commit on `raw.githubusercontent.com`; a site links it and allows `style-src https://flisk.si` and `font-src https://raw.githubusercontent.com`. The cost is the owner's decision: GitHub receives each visitor's IP address, so each site's privacy page names GitHub. A site that loads it lists `raw.githubusercontent.com` in `third_party_hosts.allow` with that reason (`flisk.si` is our own host and is skipped by the guard). The fixer in this ADR does not copy Flisk Sans.
4. **Downloads are bounded.** Only https and a short list of hosts, 5 MB a file, 150 downloads a repo, and a redirect to another host is refused.

**Where the files go** (`lib/served-dir.mjs`, shared with the privacy page of ADR 0021). The dry run on 2026-12-22 showed two ways to break a live site. A build output folder such as `dist/` is wiped by the next build, so nothing is written there: a Vite app gets `public/`, any other build is left and listed. A static site may be served under a path (GitHub Pages), so its pages use relative addresses, and the font stylesheet always does. A new assets folder is `public/` only when GEL's own files are all it holds, else `gel-static/`, so no file becomes public by accident.

## Alternatives

- **Extend `sri-integrity`.** Rejected: it exists to accept a load with a hash. Asking it for "no load" would change what a SonarCloud mirror means.
- **A build step in each repo that downloads fonts.** Rejected: 20 repos with 20 scripts; the fixer is one file, and files in the repo are reviewed and carry their licence.
- **Subset the fonts to Latin.** Rejected: it changes how pages look for Cyrillic and Vietnamese visitors, and for Fontshare it is forbidden.
- **A Worker route that proxies Google Fonts.** Rejected: it costs a Worker request per file, and the visitor still draws on Google's CSS.
- **Fontsource npm packages.** Rejected for now: it adds a dependency and a build to repos that have none; the file and the licence are the same.

## Consequences

- A repo gets one PR with some tens of font files (about 20 KB each) and licence texts. Pages look the same: same families, weights and `font-display`.
- Fonts that load in one go from Google now come from our host, so we are the ones to cache them. Assets get Cloudflare's cache.
- Fontshare leaves flisk.sh with the move to Flisk Sans; any other site that still loads Fontshare keeps being reported until it moves to Flisk Sans too.
- Flisk Sans loads from GitHub, which sees the visitor's IP address (point 5). That is the owner's decision, stated on each privacy page.
- A script or style that needs more files than the one named stays on its CDN and is listed in the PR.
- To change a font, change the link back to the CDN address and run the fixer again, or edit the files and their licences by hand.

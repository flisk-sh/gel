# 0077. Every live site is one the fixer may open, or has a reason

Date: 2026-12-27. Status: accepted. Closes the last gap of [ADR 0048](0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md).

## Context

The cloud task "Flisk: fix red default branches" must see a bug before it changes code. It may open only the hosts in the network setting of its cloud environment on claude.ai. On 25 December
translate.flisk.si was not one of them, so a run left a bug that a student had reported. Nothing had said so, and no job looked at the sites that came after.

On 27 December the setting was compared with the live sites for the first time. **22 of 66 were not in it.** All sites of the catalog of flisk.si are among the 66.

## Decision

1. **What counts as a public site is what the Site watch finds** ([ADR 0026](0026-gel-opens-every-live-site-in-a-browser.md)): the custom domains in Wrangler configs of the public repositories, the
   domains of GitHub Pages and the repository homepages under flisk.si and flisk.sh. Nobody keeps that list, so nobody can forget a site.
2. **`lib/fixer-sites.mjs` has two lists:** `REACH`, a copy of the setting, and `LEFT_OUT`, each host with the reason.
3. **A live site on neither list raises an issue** at the end of each Site watch, every 6 hours. It shows in the morning list and closes itself. `scripts/fixer-sites.mjs` without `--issue` fails instead.
4. **The run on main stays green.** A red check on main goes to the fixer, and the quickest "repair" is to write the host into `REACH`, which opens nothing.
5. **Only the owner widens what the fixer may open.** A site that waits for that decision stands in `LEFT_OUT` and says so.

## Alternatives

- **Read the setting itself.** GitHub has no way to it, and a key to the owner's Claude account in GEL is too much for this.
- **The catalog of flisk.si as the source.** A person writes it, and it leaves out the small sites, which are the ones that were missing.
- **A check in each product's own pull request.** The person who adds a site cannot change the setting, so the pull request would only wait.
- **Allow `*.flisk.si` once.** It would end the gap, but `app.flisk.si` and its subdomains hold pages that strangers made. It is the owner's to decide.

## Consequences

- The copy can differ from the setting when somebody changes one and not the other. The fixer then says in its last lines that it could not open a site.
- A new site raises an issue within 6 hours of its config reaching a default branch, also when it is not live yet.
- Sites of private repositories are not found here.

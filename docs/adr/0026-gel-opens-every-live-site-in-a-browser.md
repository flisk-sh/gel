# GEL opens every live site in a browser

Date: 2026-12-23. Status: accepted. Builds on [flisk-sh/.github ADR-0001](https://github.com/flisk-sh/.github/blob/main/docs/adr/0001-release-and-rollback.md).

## Context

On 2026-12-23 games.flisk.si showed its header and nothing else. One extra `)` in `public/app.js` kept the script from parsing. The
owner found it. Every automatic check had passed:

- The tests read `app.js` as text and never ran it.
- `safe-deploy` saw `/`, `/app.js` and `/style.css` answer 200, so it did not roll back.
- No check was red, so `red-defaults` had nothing to give the fixers.

A status code says that a file is served, not that the page works. There are more than 60 live sites in more than 100 repositories,
so a test added to one of them protects one of them.

## Decision

GEL is responsible for finding a live site that does not work. A site's own repository only gets the fix.

1. **`Site watch` opens every live site in Chrome, every 6 hours**, with the first two pages its front page links to. A page is broken when
   a script of ours throws or does not parse, a script or stylesheet of ours does not load, its content area is empty, it answers 5xx, or it
   does not open.
2. **Sites are discovered**, from the custom domains in Wrangler configs and from repository homepages. No list to maintain.
3. **The repository that serves the faulty file gets the problem.** An error in the shared bar goes to flisk.si, not to 60 sites.
4. **The fix uses the loop that exists.** `red-defaults` adds the broken sites to its list. The cloud fixers read it every hour, open the pull
   request, and the merge job merges it.
5. **No alarm on doubt.** A problem needs two looks in a row. A Cloudflare challenge is "could not be judged", a `503` with `Retry-After` is a
   pause somebody announced, and errors in a third party's script are ignored.
6. **A deploy that breaks a script is rolled back at once.** `safe-deploy` in flisk-sh/.github also checks that a page's own scripts parse.
   The watch covers what that cannot see: errors while running, shared files, and sites that deploy another way.

## Amended 2026-12-26: a green repository does not hide a broken site

Point 4 had a gap. The instructions of the cloud task "Flisk: fix red default branches" called every line that is not a Trace group a red check, and
said to skip a red check when nothing in the repository is red any more. The checks of a broken site are normally green, which is why this
watch exists, so a run that followed the text skipped the site. Some runs repaired one anyway (flisk-sh/cilytics#105), so it depended on the run.

A line that starts with "Live site" is now a kind of its own in the task (section S). It is never skipped because the checks are green. The task
sees the fault on the live site first, changes nothing when the site works again, and never takes a page away to silence a line. It keeps the
branch name and title of a CI repair, because those take the repository off the list while the pull request is open (`isCiRepair`).

## Amended 2026-12-27: a move between our own addresses is permanent

The owner asked for Search Console findings to be fixed for every site at once. A front page that sends visitors to another Flisk host with 302, 303
or 307 is now a problem, because a search engine may then keep the old address. 301 and 308 pass, and so does a redirect to a sign-in. Only the
front page is looked at. A redirect rule made in the Cloudflare dashboard has no code to repair: the line then stays until a person changes the rule.

## Alternatives

- **A parse test in every repository.** It finds this fault and no other, and needs a copy in each repository.
- **A guard on pull requests.** A guard reads files without dependencies (ADR-0004): it cannot parse modern JavaScript or see a page run.
- **A `/health` path per site.** A health path answers from the server. This server was healthy; the page was not.
- **Chrome inside every deploy.** The best moment to look, but it adds a browser to each deploy and could roll back on a flaky page. Worth
  another look when the watch has run for some weeks without false alarms.
- **An issue per broken site.** The workflow's token can write issues in GEL only, and the fixers work per repository.

## Consequences

- The first scan opened 130 pages in 77 seconds. It found the games fault by itself, and after its rules were corrected had no false alarms.
- A fault that only shows while running can stay live for up to 6 hours, then until a fixer's turn.
- It costs Workers requests, which are limited to 100,000 a day (ADR-0019): about 130 page views a run, four runs a day. Our own
  analytics are blocked, so it does not count as visitors.
- A site behind a Cloudflare challenge is not watched. On the first scan those were tools.flisk.si and library.flisk.si.
- Pages behind a sign-in, and what happens after a click, are not covered.
- Private repositories are left out, because the list is public.

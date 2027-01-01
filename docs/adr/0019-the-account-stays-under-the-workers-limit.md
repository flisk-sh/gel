# 0019. The account stays under the Workers limit by a watch and a fixed order of fixes

Date: 2026-12-22. Status: accepted.

## Context

Every flisk Worker shares one Cloudflare free plan: 100,000 requests a day for the whole account. Past it, all of them answer
error 1027 until midnight UTC. The plan stays free.

| UTC day | Requests | What was unusual |
| --- | --- | --- |
| Dec 15 | 120,635 | citable 38,008, library 16,046 |
| Dec 16 | 135,930 | citable 35,892, library 23,040 |
| Dec 17 | 107,585 | citable 30,015, library 16,689 |
| Dec 18 | 45,285 | |
| Dec 19 | 34,845 | |
| Dec 20 | 57,021 | |
| Dec 21 | 136,201 | citable 60,527: a deploy left out the connector list files |
| Dec 22 | 64,716 | |
| Dec 23 | about 96,000 | videos 31,900: a scraper. flisk-apex-headers 17,300: mostly our own audit of the live site |
| Dec 24 | 56,061 | |
| Dec 25 | 93,321 by 15:44 | videos 58,878: the same kind of scraper, with better headers |

- A normal day is 35,000 to 57,000. The account goes over when one or two Workers jump, not because everything grows.
- The causes differ: a deploy that dropped files, connector questions that ran a Worker, crawlers walking endless addresses.
- Each was found by a person, after the account was down or close to it. Usage was measured twice a week (`bench-refresh.yml`).
- Firewall rules that match a browser name do not last: on Dec 22 a crawler changed its name about a minute after the rule.

### Root cause (measured Dec 22)

**Almost every address on our sites ran a Worker, and all Workers share one daily count.** 53 Workers ran on Dec 22. A request that no
file answers runs code, also when the answer is "not found". So anyone who asks often, wanted or not, spends the same 100,000.

What pushed each day over, against the average of Dec 18 to 20 (45,717):

| UTC day | Total | Connector Workers (citable, search) above average | Biggest crawler target above average | Total without the connector part |
| --- | --- | --- | --- | --- |
| Dec 15 | 120,635 | +42,106 | library +15,791 | 78,529 |
| Dec 16 | 135,930 | +39,511 | library +22,785 | 96,419 |
| Dec 17 | 107,585 | +32,229 | library +16,434 | 75,356 |
| Dec 21 | 136,201 | +53,531 (citable only) | tools +7,738 | 82,670 |

- **Connector questions were the largest single cause.** Without that part, all four days stay under the limit.
- **Bots were the second cause, and on Dec 16 almost as large:** a count that day found about 54,500 bot requests in 22 hours, over all
  sites. The table shows only the one Worker each crawler hit hardest, so it understates them.
- The connector part is Claude asking "who are you, which tools?" when it connects. Until Dec 17 a Worker answered each time. On
  Dec 21 a deploy left out the files that answer it. These are real users of the connectors, so they are never blocked.
- **Why bots come at all:** they do not target the plan. In 24 hours the same six configuration file names were asked for on 34 to 46
  of our hosts each, about 10,200 times, all "not found". That is a scan for leaked secrets, repeated on every host name it finds.
  Many hosts that each run code turn one scan into thousands of requests. Links that never end (filters, phrases) do the same.
- **Why it kept coming back:** each fix looked at one Worker and one bot, and called it solved after a quiet hour.

## Decision

**Target:** 14 full UTC days in a row under 90,000. Until then the problem is not called solved.

**One watch.** `quota-watch.yml` runs every hour and keeps one issue open in this repository while any of these holds:

- at the pace of the last three full hours, the day ends at 90,000 or more;
- one Worker has 5,000 or more requests today and three times its quiet day (the lower quartile of the seven days before);
- a list that Claude's connectors read as a file does not answer 200.

Since Dec 26 it keeps a second issue open while the rows that all Durable Objects read (5,000,000 a day) or write (100,000 a day) are at half
of the limit, or heading for four fifths of it.

Replayed over the hourly counts of Dec 15 to 22, it raises on all four days that went over, 14 to 21 hours before the limit. On
the other days it raises once, for one hour, for the crawler on tools.flisk.si.

**Look at the visitors first.** Before a fix, split the last 24 hours of the whole account into people, our own jobs, connectors and
bots. Looking at one Worker at a time hid the largest bot for days: it asked every site for a little (added Dec 22).

**One order of fixes**, cheapest and most lasting first:

1. Repair what a deploy broke.
2. Serve what does not depend on the request as a file. Files do not count as Worker requests.
3. Do not print endless links. Filters that combine are form buttons after the first one (flisk-sh/flisk-tools#162).
4. A firewall rule comes last. It matches what the crawler does or the kind of network it runs on, never a browser name or a single
   address alone, because those change within a minute. Its description says why it exists and the date.

## The plan

| Step | Done when |
| --- | --- |
| 1. Hourly watch | this ADR is merged and the first scheduled run is green |
| 2. The next Workers that can be files: `flisk-apex-headers`, `flisk-si-edge`, `flisk-pages-headers`, `flisk-ranker` | each is a file, or its repository says why it cannot be |
| 3. Remove the tools.flisk.si rule against four or more filters, which also stops real visitors | the crawler's blocked requests stay under 100 a day |
| 4. Review | 14 days in a row under 90,000, or a new ADR says what to change |

Work outside these steps waits, unless the watch raises an alarm.

### Who the traffic was (Dec 22, 24 hours, about 119,700 requests)

| Visitor | Share |
| --- | --- |
| Claude connector calls | 33% |
| One scanner on rented servers, all sites, posing as browsers | 20% |
| Our own CI, jobs and webhooks | 13% |
| Filter crawler on tools.flisk.si | 10% |
| People: a browser that ran the page script | 9% |
| A browser name that ran no script | 8% |
| Other bots and tools | 4% |
| SEO and scan crawlers | 3% |
| Crawler on translate.flisk.si phrase links | 1% |

The scanner and the SEO crawlers are blocked and the translate crawler is challenged since 12:39 UTC. Requests on the zones, so close
to Worker runs but not equal.

Correction: the 13% for our own jobs is too high. Part of it was another secrets scanner that names itself `curl`.

### Step 2, what each Worker became (Dec 22)

| Worker | Result |
| --- | --- |
| `flisk-pages-headers` | Off its route. It only added four headers; a response header rule on the flisk.si zone sets the same four on pages.flisk.si. |
| `flisk-apex-headers` | `flisk.sh/assets/*` skips it, with the same headers from a zone rule. It stays for pages: it answers `Accept: text/markdown` and `/api/` errors, which GitHub Pages cannot. |
| `flisk-si-edge` | Six paths that only scanners ask for skip it (listed in its `wrangler.toml`), as `/assets/*` already did. It stays for pages, for the same reason. |
| `flisk-ranker` | Cannot be a file: rankings, badges and submits come from its database. Its hourly seeders stop sending repos it already lists, and robots.txt keeps crawlers off the endless `/compare?p=` links. |

## Start here next time

1. Read this file and the open watch issue. Check that the connector list files answer 200: that was the largest jump so far.
2. Compare each Worker's day with its quiet days, then split the visitors. Compare with the tables here.
3. Say which earlier fix held and which did not, then take the next step of the plan. Add what you learn to this file.

| Tried | Result |
| --- | --- |
| Connector lists as files (Dec 17) | Worked: citable from 30,000 or more a day to 5,600 to 8,000 |
| Live check of those files after a deploy (Dec 21) | Added after the deploy that dropped them |
| Blocking single addresses or a browser name | Failed: the crawler changed within a minute |
| Matching what a crawler does (library, tools) | Worked: tools fell from 1,286 to 127 runs an hour |
| Form buttons in place of endless links (tools, translate) | Live Dec 22, full day not measured yet |
| Block by network for the scanner on rented servers (Dec 22, 12:39 UTC) | No scan seen in the first hour. It comes in waves, so not proven |
| Files for the rest of the connector questions on search | Not possible, see below |
| No prompts on search, so Claude asks one question less (Dec 25) | Live, full day not measured yet |
| A block on every port but 80 and 443, both zones (Dec 25, 16:18 UTC, in the dashboard) | Live, full day not measured yet. Scanners reached Workers that way about 2,100 times that day |
| Form buttons in place of the search links on videos (Dec 23, 22:32 UTC) | No drop in the first 45 minutes: it works through a list of addresses it had already collected (below) |
| A challenge for the scraper on videos, on what its requests lack (Dec 23, 23:18 UTC, in the dashboard) | Worked at once: `flisk-videos` fell from about 60 runs a minute to 1 to 3. One night is not a full day |
| The same rule, two days later (Dec 25) | Failed: the scraper now sends what it lacked. About 125 runs a minute got through |
| A challenge for how the scraper opens pages on videos (Dec 25, 13:51 UTC, in the dashboard) | Worked at once: `flisk-videos` fell from about 125 runs a minute to between 0 and 6. A full day is not measured yet |
| GEL finds such links by itself (`crawl-loop`, ADR 0041) | New on Dec 23; no repository fixed by it yet |
| The icon of flisk.sh skips its Worker (Dec 23) | Live: one run less per page load, about 5,200 on Dec 23 |

### Picking a Flisk project (Dec 24, an estimate)

Ship and Analytics can ask Flisk Platform for a person's projects ([connectors ADR 0151](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0151-one-project-a-practice-account-and-switching.md)). Read from the code, not measured: at most 2 more Worker requests each time a signed-in person opens the page, one on the service and one on Platform. The second is skipped for 60 seconds after an answer. 500 opens a day would be about 1,000 requests, 1% of the limit. Crawlers do not cause it, because it needs a sign-in. Compare Ship, Analytics and Platform with their quiet days before Grow and README Score get the same.

### The scraper on videos.flisk.si (Dec 23)

- 87,360 Worker requests by 22:30 UTC, about 95,000 for the day. `flisk-videos` had 28,758 (a quiet day: 197): 200 to 700 an hour
  from 08:00, then about 3,400 an hour from 15:00. `flisk-apex-headers` had 17,055 (a quiet day: 2,769), in bursts at 00:00, 01:00
  and 11:00 UTC. Nobody looked into those bursts on that day.
- It walked a loop: watch page, "More like this" (a search for the title), twenty more watch pages. A live tail of 29 requests
  showed only `/?q=<a video title>` and `/watch`.
- It came through rented proxy networks (Bright Data, Code200, RCN, LeaseWeb and others): over 400 addresses in under three hours,
  none with more than 14 requests. Three fixed browser names (Edge 148, Firefox 151 and Chrome 149 on a Mac), full browser headers,
  no referrer. robots.txt already disallowed `/?` and `/watch`; it did not read it. So neither an address, a browser name nor a
  missing header marks it.
- After the fix it kept the same pace, about 300 requests per 5 minutes. A second tail showed why: 30 of 31 searches still had
  the title written with `%20`, the form only the removed link produced (a form and an address bar send `+`). It no longer finds
  new searches, but each search it already holds still lists twenty videos. So removing the links stops the loop from growing; it
  does not stop a crawler that is already inside it. That takes step 4 of the plan, or waiting until its list is empty.
- The owner then allowed step 4. One more condition in the challenge rule of flisk.si (rule 5) matches page loads that name
  Chrome, Edge or Firefox but lack something those browsers always send. Real Chrome and the app's own browser still open the
  search and watch pages, `/api/search` is not touched, and the runs fell within a minute. What it matches is kept in the
  dashboard, not here.
  The rules as they were are in the dashboard's localStorage key `flisk-waf-backup-1223`.
- Correction to "no missing header marks it" above: one does. A third tail (48 requests in 46 seconds, 45 addresses, all the
  scraper) showed one thing that real Chrome, Edge and Firefox send on every page load and the scraper never does.
- The same condition is on the challenge rule of flisk.sh too (rule 1), and on flisk.si it holds for every host, because the
  same tool can move to another site. It skips `/mcp` and verified bots.
- A trap: Safari and every iPhone browser do not send that thing either, on any page load. A condition that only asks whether it
  is missing was live on videos.flisk.si from 23:19 to 23:29 UTC and showed the challenge to Safari visitors. The
  condition that stays also asks for something only the browsers the scraper names send. Before saving a rule on what browsers
  send, load the page once with Safari's engine and once with Chrome, and read both in `wrangler tail`.
- Checked after saving: a request shaped like the scraper gets the challenge; the same request with the missing part, a
  Safari-shaped one, plain `curl`, real Chrome on videos.flisk.si and flisk.sh, and `Claude-User` on `/mcp` of search and
  citable get 200.
- Numbers: `flisk-videos` ran 291 to 297 times per 5 minutes until 23:15 UTC, then 6 and 5. In the first 10 minutes 96 requests
  were challenged and none solved; before, the scraper sent about 600 in that time, so it slows down when it is refused. The
  account was at 94,006 at 23:29 UTC.
- Two agent sessions changed the same rule within a minute of each other. The second one appended, so nothing was lost. Read
  the rule again right before saving and only append; never write it back from a copy read earlier.
- Fix: flisk-sh/videos#44. "More like this", the filters and the pager are form buttons. Results still link to their videos.
- A trap when reading the numbers: the zone showed 31,000 more requests to `/cache/watch/v1`, `/cache/sepia/v1` and
  `/cache/archive/v1` with no browser name. Those are the Worker's own Cache API reads and writes. They are not Worker requests.
- The watch issue cannot name a Worker that no public repository names, and `wrangler`'s login cannot read the numbers. They are in
  the dashboard: `workersInvocationsAdaptive` by `scriptName` and hour, then `httpRequestsAdaptiveGroups` for the host, then
  `wrangler tail <worker> --format json` for the addresses and networks.

### The scraper on videos.flisk.si came back (Dec 25)

- `flisk-videos` had 58,878 of the account's 88,612 requests by 13:50 UTC. It grew from 141 runs at 01:00 to about 7,100 an hour
  from 09:00. On Dec 24 it had 5,222.
- A live tail of 60 seconds held 91 page requests from it, all with one browser name (Chrome 145 on Windows), from rented proxy
  networks (Code200, EGIHosting, Ace Data Centers, LeaseWeb and others). Its headers are now complete, so the rule of Dec 23 no
  longer matched it. A rule on a missing header lasts about two days.
- It still asks for the old addresses it collected (`/watch?src=`, `/?q=`). Since the videos pages have their content in the path,
  each of those is a redirect and then the page: two Worker runs for one page.
- Fix: one more condition in challenge rule 5 of flisk.si, on how it opens pages and not on what it calls itself. It covers only
  the watch and search pages of videos.flisk.si. What it matches is kept in the dashboard. The rules as they were are in the
  dashboard's localStorage key `flisk-waf-backup-1225`.
- Checked after saving: requests shaped like the scraper get the challenge. The home page, a click inside the site, a visit from
  another site, an iPhone Safari request, plain `curl` and `/api/search` get 200, and real Chrome opens a search page.
- In the first minute and a half 35 requests from 33 addresses were challenged and none was solved.
- **The watch worked and nobody acted.** It opened flisk-sh/gel#664 at 05:32 UTC, when the account had used about 17,000. The rule
  came more than eight hours later, after Cloudflare's own mail.

What was left after the scraper, about 3,500 to 4,000 runs an hour from 11:00 to 13:50 UTC, was not bots:

- `fleet`, up to 850 an hour: a cloud agent session of our own that made pods. It ended by itself.
- Six connectors without list files: `mail-score`, `eol-check`, `link-preview`, `real-package`, `pin-check` and `flisk-connectors`.
  Each had 130 to 270 runs an hour, because each opening question from Claude ran a Worker.

Five of them answer from files since 14:12 UTC the same day, like citable and search:

- Each repository holds `public/mcp-lists/`, and a test fails when a file differs from what `/mcp` answers.
- The two redirect rules of search, readme and build now name these five hosts too, and the watch checks their files. The rules as
  they were are in the dashboard's localStorage key `flisk-redirect-backup-1225`.
- Checked: Claude Code's two questions come from the file on all five, a question with another id still gets a live answer, and
  one real tool call on each connector works.
- `flisk-connectors` stays as it is. It answers 401 to a caller who is not signed in, and that 401 is what starts the sign-in. A
  public file would hide it. A change there needs its own ADR in flisk-sh/connectors.
- For agents: do not poll a file that is not live yet. A missing file runs the Worker each time. Wait for the deploy run on GitHub,
  then ask once.

### What was left once the scraper stopped (Dec 25, 15:57 UTC)

94,354 requests by 15:57 UTC. The 14:00 hour ran 2,530, the 15:00 hour about 1,900. To last until midnight it had to be about 700.

| Worker | Requests in the 15:00 hour, until 15:57 |
| --- | --- |
| `flisk-search` | 370 |
| `citable` | 274 |
| `flisk-ranker` | 169 |
| `flisk-connectors` | 131 |
| `flisk-videos` | 116 |
| `analytics` | 116 |
| `flisk-app-builder-mcp` | 98 |
| `flisk-apex-headers` | 86 |
| `fleet` | 56 |
| the five connectors that got list files at 14:12 | 20 together, from about 900 an hour before |

- **The connectors alone (about 900 an hour) were above the 700 that were left.** They are real users and are not cut. So once a scraper has
  taken 59,000, stopping our own jobs cannot save the day. It has to be stopped in its first hours.
- Our own scheduled jobs are a small part now. Most requests of our headless browsers went to `flisk.si/assets/*`, which skips the Worker.
- The list files work: the five connectors fell from about 180 an hour each to fewer than 10.
- The issue now also shows requests per hour for each Worker. The totals of the day kept the stopped scraper on top.

### Scanners came in through side ports (Dec 25)

- Cloudflare answers on more ports than 80 and 443, and a Worker's custom domain runs there too: 2053, 2083, 2087, 8080, 8443 and
  others. From Dec 23 to 25 the two zones got 7,426 such requests, 4,941 of them past the firewall. On Dec 25 it was 2,124 by
  16:16 UTC.
- They asked for shop and admin pages with changing iPhone names, mostly from Hong Kong, on `real-package`, `inference`,
  `run-my-agents`, `diagram`, `library`, `websites` and `ranker`. None came from Claude, our own tools or the owner, and no
  repository uses such a port.
- Fix: both zones block every port but 80 and 443. It needs no browser name and no address, so a scanner cannot dress up to pass it.
- To see them: in `httpRequestsAdaptiveGroups`, filter `clientRequestHTTPHost_like: "%:%"`.
- Two smaller gates in the same change: one more SEO crawler on the block list of both zones, and the challenge of the videos pages
  now also covers the compare pages of ranker.flisk.si. The rules as they were are in the dashboard's localStorage key
  `flisk-waf-backup-1225b`.
- Checked after saving: five side ports on one host, 8080 on ranker and 8443 on flisk.sh get 403. The home pages of ranker, chat and
  flisk.sh, an iPhone Safari request, Claude's tool list on four connectors and real Chrome on the compare page work.
- What bots are now: from 14:15 to 16:16 UTC the account ran 4,795 times. Most of it was Claude's connector calls and our own
  jobs, uploads and cloud sessions, so more firewall rules cannot save much more. The 17,000 requests from headless Chrome in that time were our own
  test runners loading files of flisk.si, which run no Worker.
- A one-minute burst of 395 runs at 15:54 UTC was `curl` from Anthropic's network: a cloud agent session, not a scan.

### An AI crawler that runs the page script (Dec 26)

- ExaSearchBot made about 5,000 of the Worker requests between 12:00 and 17:34 UTC, nearly all in the hour from 14:00, when it read
  trends.flisk.si. The account was at 35,709 at 17:34 UTC.
- It runs the page like a browser, so one page of a static site still cost two requests: `/api/me` on Trends and `/e` on Analytics.
- It names itself, so both zones block it by name, except `/robots.txt`. The price: Exa's search no longer finds our pages.
  The rules before it are in the dashboard's localStorage key `flisk-waf-backup-1226b`.

### The first day with every gate (Dec 26, until 12:06 UTC)

- 20,009 requests in the first twelve hours. Dec 25 closed at 115,549.
- The gate of ADR 0063 took the check off videos.flisk.si by itself (issue closed 01:57 UTC) and has not had to turn on again.
- One server sent about 1,570 requests for password files, mostly to chat.flisk.si. 938 were stopped. The rule knew the plain names only, so
  names with a different case, an extra sign or double encoding ran the Worker. Both zones now match those too; the exact text is in the
  dashboard, the rules before it in its localStorage key `flisk-waf-backup-1226`. No such request had found a file.
- A 200 for a made-up file on business.flisk.si or platform.flisk.si is their home page, which they give for every unknown address.

### The other daily limit: rows read by Durable Objects (Dec 26)

Cloudflare warned at 90% of 5,000,000 rows read. This is not the request limit, and bots had no part in it. By 18:15 UTC our own ledger
(`gel-ledger`) had read 5,044,574 rows in about 1,300 requests; every other Durable Object together read under 3,000. The day before it read 2,937,386.
The cause was questions that walk through a whole table that grows every day, repaired in ADR 0053. To see it per object: `durableObjectsPeriodicGroups`
with `sum { rowsRead rowsWritten }` by `namespaceId`, in the same GraphQL API.

The repair went live at 18:23 UTC. In the first two minutes 21 requests read 7,161 rows, about 340 each, against about 4,800 before. At 1,500 requests a
day that is about 500,000 rows, a tenth of the limit; that day figure is an estimate until a full day has passed. The block came later than Cloudflare's mail (18:21 UTC): at 18:22
every site still answered 200, by 18:31 the ledger threw "Exceeded allowed rows read or written in Durable Objects free tier". Until midnight UTC that also
took down ads.flisk.si (500) and the call counters of search and citable (503). A page must not need a Durable Object to open.

**The other Durable Objects, read in the code on Dec 27.** 19 more repositories use them. Together they read 2,195 rows on Dec 26 (until 23:40 UTC, with
storage stopped from about 18:31), and none read more than 575. A Worker runs at most 100,000 times a day for the whole account, so a request
that reads a handful of rows cannot use up 5 million. One whose reads grow with a table can. Four places grew or answered badly:

| Where | What it did | Now |
| --- | --- | --- |
| Platform, the desk of practice sessions | each call walked through all sessions of the last 30 days, up to 100 more a day | an index for each question, and Learn's sessions are kept for 24 hours |
| The call counter that 9 sites copy (`mcp-count/counter.js`) | each look at the total read a row per tool | the total is kept in memory |
| Learn, the public list of badges | each look read a row per badge | the list is kept in memory until a badge changes |
| Ship, previews of pull requests | an error page while storage was stopped | a 503 that says to try again later |

The rule for a new Durable Object: what one request reads does not grow with the table. A test asks SQLite for the plan of each question and fails on
`SCAN`, as `tests/ledger-reads.test.mjs` does.

### The owner's block for Dulles (Dec 25)

- The owner saw most requests come through Dulles (IAD) and asked to ban it. Measured first: about 76,000 of the 121,000 requests there
  that day were Claude's connector calls. The scraper on videos sent about 5% of its requests that way.
- A firewall rule cannot name Cloudflare's data centre, only the visitor's city. Since 16:24 UTC both zones block Dulles, Ashburn,
  Sterling, Herndon, Reston, Chantilly, Leesburg and Manassas, except Anthropic, GitHub and Microsoft networks (GitHub's runners),
  `/mcp`, APIs, webhooks and our own tools. AI search crawlers from those towns are blocked too.
- The first two hours showed two mistakes, repaired at 18:13 UTC: our job that reads `cilytics.flisk.si/data.json`, and an uptime
  monitor. After a rule like this, read what it blocked the same day.
- Past the limit: the account passed 100,000 requests at about 18:00 UTC on Dec 25.

### The bursts on flisk.sh were our own audit (Dec 23)

- `flisk-apex-headers` ran 7,494 times at 00:00 UTC, 2,633 at 01:00, 3,065 at 11:00 and 1,028 at 12:00. A quiet hour is
  under 300.
- It was not a bot. 60,158 zone requests came from headless Chrome at two addresses of the owner's own network: an agent
  session audited the fonts on every page of the live site's sitemap with Playwright, many times over.
- Each page load asked for four font files and the icon, and each of those ran the Worker: about 14,000 Worker requests,
  15% of the day.
- Since the change to Flisk Sans (about 12:00 UTC) the pages no longer load `/fonts/*` from flisk.sh. The icon no longer runs
  the Worker either: `flisk.sh/favicon.ico` and `flisk.sh/favicon.svg` are Workers routes with no Worker, and the response
  header rule for `/assets` covers them (flisk-sh/website#385). So a page load costs one run.
- For agents: audit a local build, not the live site. If it must be the live site, load a few pages once. Our own tools spend
  the same 100,000 as everyone else.

### Connector calls on search.flisk.si (Dec 22)

- 8,719 calls in 24 hours ran the Worker. About 88% were list questions, by the size of the answer. A live log of 13 list questions
  showed the same: 12 came from Claude's web client.
- That client numbers its questions from a random start in each session, and an answer must repeat the number. A file cannot. Claude
  Code uses fixed numbers, so files already answer most of its questions.
- It asks three things: discover, tools, prompts. If the connector stops offering its two prompts, the third should stop: about 2,300 a
  day. This removes a feature, so the owner decides.
- **Decided on Dec 25: removed** (flisk-sh/search#141, live since 15:55 UTC). `server/discover` and `initialize` name only `tools`,
  and `prompts/list` answers "Method not found". The four tools do not change. The saving is not measured over a full day yet:
  compare `flisk-search` on Dec 26 with the days before.
- For a new connector: name a list in `capabilities` only if people use it. Claude asks for each one in every session.
- Search is growing: 6,108 runs by 13:00 UTC, against 4,804 the day before. This growth is use, not bots.
### Why the bots come (Dec 22)

- Nobody has to know flisk to find it. A certificate for a hostname goes into the public Certificate Transparency logs, and the two
  zones hold certificates for about a hundred names. Scanners ask each name they find for secret files (`/config.js`, `/.env`,
  `/openapi.json`, `/.git/`). Crawlers follow the public links between the sites. This is inferred from what they ask for; the
  requests do not say how a name was found.
- It hurts because every request that runs a Worker counts, also a 404, and all Workers share one count. So the work is to make a
  junk request cost nothing (a file, or a block before the Worker), not to stop bots from arriving.

First check after the rules of 12:39 UTC (12:45 to 13:50, zone requests): the firewall stopped or challenged about 420 requests,
6 requests for scanner paths got through, and 42,636 Worker requests had run by 13:53 UTC, a pace of about 75,000 for the day.
One day is still needed to say it held. Our own CI, deploys and webhooks were the largest part of what was left.

### A third daily limit: requests to Durable Objects (Jan 1, 2027)

On January 1 apps of the account answered "Exceeded allowed volume of requests in Durable Objects free tier". Every call to an object and every
alarm counts, up to 100,000 a day. The quota watch counted the rows and not these, so nothing said who used them. It now counts them, opens the
same issue as for the rows when they are heading past the limit, and writes the Workers that ask the most in its log on every run. Trace watch
reads this error as one cause of the whole account, as it does for the rows.

## Alternatives

- Workers Paid: ends the limit, but the account stays on the free plan while nothing earns money.
- A server of our own in front of the connectors: planned when connector questions were about 60,000 requests a day. Since the
  lists are files, citable has 5,600 to 8,000 on a normal day, so it stays off unless step 4 fails.
- Cloudflare's Bot Fight Mode: it cannot be skipped by a rule on the free plan, so it could challenge the connectors.
- Firewall rules in a public repository: crawlers could read them. They stay in the dashboard.

## Consequences

- The watch reports, it does not change a firewall rule or roll back a deploy. An agent or a person acts on the issue. Since Dec 25 the
  gate of [ADR 0063](0063-the-gate-challenges-a-site-whose-traffic-jumps.md) turns on the bot check by itself. Its check on every site, for
  a crowd spread over many sites, is proposed there.
- A jump under 5,000 requests stays unseen until the whole day is at risk.
- The issue is public, so a Worker that no public repository names is shown as "a private Worker".

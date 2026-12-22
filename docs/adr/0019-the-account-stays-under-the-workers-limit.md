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

- A normal day is 35,000 to 57,000. The account goes over when one or two Workers jump, not because everything grows.
- The causes differ: a deploy that dropped files, connector questions that ran a Worker, crawlers walking endless addresses.
- Each was found by a person, after the account was down or close to it. Usage was measured twice a week (`bench-refresh.yml`).
- Firewall rules that match a browser name do not last: on Dec 22 a crawler changed its name about a minute after the rule.

## Decision

**Target:** 14 full UTC days in a row under 90,000. Until then the problem is not called solved.

**One watch.** `quota-watch.yml` runs every hour and keeps one issue open in this repository while any of these holds:

- at the pace of the last three full hours, the day ends at 90,000 or more;
- one Worker has 5,000 or more requests today and three times its quiet day (the lower quartile of the seven days before);
- a list that Claude's connectors read as a file does not answer 200.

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

### Step 2, what each Worker became (Dec 22)

| Worker | Result |
| --- | --- |
| `flisk-pages-headers` | Off its route. It only added four headers; a response header rule on the flisk.si zone sets the same four on pages.flisk.si. |
| `flisk-apex-headers` | `flisk.sh/assets/*` skips it, with the same headers from a zone rule. It stays for pages: it answers `Accept: text/markdown` and `/api/` errors, which GitHub Pages cannot. |
| `flisk-si-edge` | Six paths that only scanners ask for skip it (listed in its `wrangler.toml`), as `/assets/*` already did. It stays for pages, for the same reason. |
| `flisk-ranker` | Cannot be a file: rankings, badges and submits come from its database. Its hourly seeders stop sending repos it already lists, and robots.txt keeps crawlers off the endless `/compare?p=` links. |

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

## Alternatives

- Workers Paid: ends the limit, but the account stays on the free plan while nothing earns money.
- A server of our own in front of the connectors: planned when connector questions were about 60,000 requests a day. Since the
  lists are files, citable has 5,600 to 8,000 on a normal day, so it stays off unless step 4 fails.
- Cloudflare's Bot Fight Mode: it cannot be skipped by a rule on the free plan, so it could challenge the connectors.
- Firewall rules in a public repository: crawlers could read them. They stay in the dashboard.

## Consequences

- The watch reports, it does not change a firewall rule or roll back a deploy. An agent or a person acts on the issue.
- A jump under 5,000 requests stays unseen until the whole day is at risk.
- The issue is public, so a Worker that no public repository names is shown as "a private Worker".

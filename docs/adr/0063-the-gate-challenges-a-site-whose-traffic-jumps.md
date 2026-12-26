# 0063. A gate turns on the bot check for a site whose traffic jumps

Date: 2026-12-25. Status: accepted. The owner said yes to the new right that ADR 0062 describes. Adds to ADR 0019.

## Context

On 25 December a scraper used 59,000 of the account's 100,000 daily Workers requests on one site. The rule that stopped it was written at
13:51 UTC. The scraper passed 1,000 requests an hour between 03:00 and 04:00. A person was needed for the rule, and nobody was there at night.
Two days earlier the same scraper had passed another rule by changing its headers, so a rule about how a bot looks does not last.

## Decision

`quota-gate.yml` runs every 15 minutes and looks at each Worker's last 60 minutes.

- **On:** at least 1,000 requests, at least 8 times the Worker's quiet hour, and at least half of what runs it are page visits.
  The site then gets Cloudflare's managed challenge.
- **Off:** after 6 hours, once there are fewer than 200 checks an hour and the traffic no longer jumps.
- **Never checked:** `/mcp`, APIs, sign-in, webhooks, badges and files, Claude, GitHub, search engines Cloudflare has verified, and our
  own tools. Four sites are never gated, because other sites or sign-in depend on them (`NEVER` in `lib/quota-gate.mjs`).
- The videos home page and its hand-picked films (`/watch/vimeo/`) stay open while videos is gated (`OPEN` in `lib/quota-gate.mjs`), by the owner's
  choice of 25 December. Its old addresses with `?q=` have the lasting check of flisk-sh/secrets ADR 0037.
- At most 4 sites at once. More than that is not a crawler on one site, and a person has to look.
- One rule per zone belongs to the gate, "GEL gate [keep]". It writes no other rule. Which sites are gated since when is kept in that
  rule's description, so there is no other state to lose.
- It opens one issue and mentions the owner once for each newly gated site. The owner can stop it with the repository variable `GEL_GATE=off`,
  or keep a site out with `GEL_GATE_SKIP`.

Replayed over the hourly counts of 18 to 25 December, the first test (1,000 requests and 8 times a quiet hour) holds for six Workers. On 25 December it
holds only for videos, in the hour from 03:00 UTC, at whose end the scraper had used about 3,000 requests. Two of the six were not crawlers: Claude's own
questions on citable (Dec 21), and our own font audit on flisk.sh. The page-visit test tells the first one apart: in one hour of the scraper 7,137 of the 7,138
requests that ran the Worker were page visits, in one hour of the citable jump 4 of 2,188.

The first run, on the evening of 25 December, corrected this test. The scraper was back with a real browser that passed the older rule and also
loaded icons and scripts, so only 45% of all its requests were page visits and the gate left it alone. Files run no Worker, so they are not
counted now: the same hour gives 99%.

**The key.** `CLOUDFLARE_GATE_TOKEN` can change the firewall of flisk.si and flisk.sh. flisk-sh/secrets makes and replaces it. It lives in the
GitHub environment `firewall-gate`, which only `main` can use, so a pull request cannot read it.

## Alternatives

- **A fixed rate limit.** The free plan has one such rule and citable uses it. The scraper used hundreds of addresses, none with many requests.
- **The check on every site, always.** Each visitor would pay for the bots, and links opened from mail or chat would meet it first.
- **Cloudflare's Bot Fight Mode.** The free plan cannot exempt the connectors from it (ADR 0019).
- **A Worker that runs every minute.** Faster, but it keeps the firewall key in a Worker and spends the same daily limit.

## Consequences

- A jump is met within about 15 to 30 minutes. The heartbeat (ADR 0031) starts the gate: on its first evening GitHub ran the gate's own
  schedule once in four hours. That schedule stays, for the day the heartbeat's chain breaks.
- A real crowd on one site meets the check too, for at least 6 hours. Most browsers pass it without a click.
- It does not meet a bot on an API or on files. The log says so, and the watch of ADR 0019 still raises its alarm.
- flisk.si may hold 5 custom rules on the free plan. To make room, the GPTBot block of library.flisk.si moved into the other block rule and
  the tools.flisk.si challenge into the other challenge rule, with every condition kept. The gate takes the fifth slot, so the next new
  rule has to join an existing one.
- flisk-sh/secrets ADR 0037 is the lasting check on the old addresses of videos.flisk.si. The gate is for the next site, which nobody
  has listed yet.

## Changed on 2026-12-26: a floor per site, and installs are never checked

At 14:44 UTC the gate turned the check on for flisk.sh. A Worker had jumped, but only 15 requests had come to the site itself: the floor of 1,000 was
tested on the Worker's total and not on the site. A terminal cannot pass a check, so `curl -fsSL https://flisk.sh/install.sh | sh` got an error 403
for hours.

- A site is gated only when at least 1,000 requests came to that site.
- `/install`, `/install/jekyll` and files ending in `.sh` or `.ps1` are never checked, on any site. The owner said yes to this lasting exception on
  26 December. A scraper can load these few files without a check; pages can still be checked.

## Proposed on 2026-12-26: the check on every site

Status: proposed. It is live only once the owner merges the pull request that adds this section.

**Why.** The gate looks at one Worker at a time. A scan spread over many sites stays under 1,000 requests an hour on each, so it opens nothing: 7,680 an hour
over 40 sites trips no site, while the same crowd on one site does. This has happened: on Dec 16 about 54,500 bot requests came in over all sites, and on Dec 22 one
scanner on all sites was 20% of the day (ADR 0019).

**On**, when all three hold:

- the last 60 minutes and the average of the last three full hours both lead to 100,000 or more requests by midnight UTC. Page visits of sites that are gated by
  themselves are left out, because they are about to stop;
- at least a third of what is left of the last hour is page visits. The check does not meet connector calls, so it stays off when they are the cause (Dec 21);
- `GEL_GATE_ALL` is not `off`.

**Off:** after 6 hours, once the day is heading for fewer than 90,000. The count starts again at midnight UTC, so a new day soon ends it.

It uses the gate's own rule in both zones, so it needs no new slot, right or key. The exemptions are the same: connectors, APIs, sign-in, files, verified search
engines and the videos pages that stay open. The four sites that are never gated and those in `GEL_GATE_SKIP` are left out. It opens the same issue and
mentions the owner once.

**What it costs.** On such a day a real visitor of any site may see a short check, also one who comes from Hacker News. A program that reads a page address without being a
verified bot, such as an uptime monitor, is refused; ADR 0019 tells of one that a rule for whole towns stopped. So read what the rule met on the first day it is on.
The alternative on such a day is error 1027 on every Worker until midnight UTC.

**What is not proven.** The hourly counts of Dec 16 and 22 are not in this repository, so the tests use an invented day: 2,000 requests an hour, plus 3,000, 5,000 or
7,680 from 03:00. The day stays under the limit in all three. The script ran against a stand-in for Cloudflare, not the account. After the merge, start the
workflow once with `dry_run`.

Rejected: a lower threshold for each site (a scan over 40 sites is about 190 an hour on each, which a busy hour also reaches), and naming every host in the rule (about a
hundred names come close to Cloudflare's 4,096 characters).

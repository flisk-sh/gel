# 0085. A value that several repositories share is checked against one list

Date: 2026-12-27. Status: proposed, waits for the owner. Nothing here is built and no check is switched on. Builds on [ADR 0082](0082-guards-are-split-into-core-and-house.md).

## Context

The owner asked to turn what the projects keep running into into GEL rules, for example sign-in addresses, API and SDK versions and MCP addresses that differ from one
repository to the next. The projects collected a list: twelve scored rules, nine working rules and 34 candidates without a score. This ADR decides on the first four
rules and says for every other item where it goes.

The four have the same shape. A value lives in many repositories, each copy was right on the day it was written, and nothing compares them afterwards.

### What we found

Checked again on 2026-12-27, in the code on the default branches of the public repositories and with a few requests to the live servers.

| # | Rule | Found | Differs from the collected list |
| --- | --- | --- | --- |
| 1 | A site that uses Flisk Login is on login's list | Search and Trends set `LOGIN_ORIGIN` to login and are not in `login/src/sites.js`. Login logs that today (`site_not_on_list`), and its code says it will refuse them once the log is empty | The portal template is missing too. It is a template, so it needs an exception, not a line |
| 2 | An MCP server has one public address | `build.flisk.si` and `mcp.flisk.sh` are routes of one Worker, and our own pages name both. Helpdock is named under `.si` in one file and under `.sh` in three others | Nothing. The two `.sh` addresses could not be opened from here |
| 3 | Workers use one `compatibility_date` | 60 configs: 33 on 2026-10-01, 18 on 2026-11-01, 5 on 2026-11-09, 2 on 2026-12-01, 2 on 2025-01-01 | It counted 59, with 19 on 2026-11-01 and 3 on 2026-11-09 |
| 4 | MCP servers offer one list of protocol versions | Three lists among the live servers that offer one. Search and the app builder offer only 2025-03-26 beside 2026-07-28. Fleet, Code and Browser repeat whatever version the client names | **Pages contradicts itself:** `server/discover` offers 2025-06-18, and `initialize` answers a client that asks for it with 2025-03-26. The demo server has no `server/discover` either |

Two facts change what the rules should say:

- **GEL is a source of the difference in rule 4.** [`lib/fix-mcp.mjs`](../../lib/fix-mcp.mjs) writes three versions into a server, while [`docs/mcp-connectors.md`](../mcp-connectors.md) asks for four.
- **The date in rule 3 is not only a label.** By [Cloudflare's list](https://developers.cloudflare.com/workers/configuration/compatibility-flags/) nothing switches on after 2026-10-01 and up to
  2026-11-01, so that move changes no behaviour. On 2026-11-17 four things do, among them a [stricter module loader](https://developers.cloudflare.com/changelog/post/2026-11-02-module-registry-default/). From 2025-01-01 there are dozens.

## Decision

### 1. The check is in Core, the value is in the house

Each shared value has one place, and a check compares a repository with it. The value is never written into a check. Three of the four values go in one file of the Flisk house,
`house/flisk/values.json`. The fourth, the list of sites, already has a home in login, and stays there.

| Check | Set and family (ADR 0082) | Kind | It reports | The value |
| --- | --- | --- | --- | --- |
| `login-listed` | House, `flisk-site` | `worker` | a Worker that sends people to login and whose own domain is not on login's list, or is there without a sign-in address | `login.flisk.si/sites.json`, read by `gel-ctx` at the start of a run |
| `mcp-address` | Core, `agents` | `mcp` | a file that names a retired MCP address; a Worker that serves `/mcp` on a second host that is not listed as retired | `mcp.retired`: old address, new address, and why the old one still answers |
| `worker-date` | Core, `worker` | `worker` | a `compatibility_date` older than the floor. A newer one passes | `worker.compatibility_date_floor`, to start with 2026-11-01 |
| `mcp-versions` | Core, `agents` | `mcp` | a server that repeats the client's version unchecked; that offers different versions in `server/discover` and `initialize`; or that offers another list than the house's | `mcp.versions`: 2026-07-28, 2025-06-18, 2025-03-26, 2024-11-05 |

All four **report**. None blocks, and moving one to `block` is a later decision of the owner. With no house, `worker-date` does not apply, `mcp-address` has no retired addresses to look for,
and `mcp-versions` keeps its first two findings, which are errors for anybody: the [specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) says that
a server answers an unknown version with one it does support.

**Way in.** Each was found in two repositories or more, which is what ADR 0082 asks. **Budget.** With the seven API checks of ADR 0082, Core goes from 89 to 92 of 100, and the Flisk house from 11 to 12 of 20.

### 2. How each one stays honest

- **`login-listed`** never judges on a missing answer. When login does not answer, the result is "does not apply", with the reason. Hosts that use login for one step only (`connectors.flisk.si`, `flisk.sh`),
  login itself and templates are exceptions in the house file, each with a reason. It sees only a site that sets `LOGIN_ORIGIN` in its Wrangler config; one that writes the address in its code is missed.
- **`mcp-address`** skips changelogs, ADRs and stored test results: they say what was true then. A retired address keeps working. The check is about what we publish, and it never asks to remove a route.
- **`worker-date`** is a floor and not "the same everywhere", because moving seven Workers back would be wrong. The floor goes up by a pull request that says which behaviour switches on in between.
- **`mcp-versions`** reads the source first, and the stored probe where there is one. `gel mcp-probe` gets one more request, with a version nobody supports, to see whether the server repeats it.
  2025-11-25 is a real version that none of our servers offers. It stays off the list until one server was tested with it.

### 3. Fixing

A new fixer is tried in two repositories first ([ADR 0075](0075-a-new-rule-is-tried-in-two-repositories-first.md)).

| Check | Who fixes it |
| --- | --- |
| `login-listed` | An agent adds the line in login, with the sign-in address the site really uses. Its daily check opens that address. A change to sign-in always asks the owner |
| `mcp-address` | A fixer replaces the address in documents. A listing in a directory outside our repositories is changed by a person |
| `worker-date` | A producer of the batch, only from 2026-10-01 or later to 2026-11-01, where no behaviour changes. The two Workers on 2025-01-01 get a pull request of their own, tried live first |
| `mcp-versions` | First `lib/fix-mcp.mjs` reads the house's list. Then an agent fixes the servers that repeat or contradict |

One shared handshake file for all MCP servers would end the difference at its source. It is left for later: the servers are written in different styles, and the check shows first how many would use it.

### 4. The order

The scores come from the collected list and are estimates: impact × confidence × ease, each 1 to 10.

| Step | Phase | I | C | E | ICE | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1. `login-listed`, and the lines for Search and Trends | P0 | 7 | 9 | 9 | 567 | [login's list](https://github.com/flisk-sh/login/blob/main/src/sites.js) has neither; [Search](https://github.com/flisk-sh/search/blob/main/wrangler.toml) and [Trends](https://github.com/flisk-sh/trends/blob/main/wrangler.toml) use login |
| 2. `mcp-address` | P0 | 7 | 9 | 8 | 504 | [one Worker, two addresses](https://github.com/flisk-sh/flisk-cli/blob/main/workers/app-builder-mcp/wrangler.toml) |
| 3. `worker-date` | P0 | 5 | 10 | 9 | 450 | [60 configs counted](#what-we-found) |
| 4. `mcp-versions`, starting with our own fixer | P1 | 8 | 9 | 6 | 432 | [three versions in our fixer](../../lib/fix-mcp.mjs), [four in our guide](../mcp-connectors.md) |

One pull request each. They need the cards and `house/flisk/` of ADR 0082 first.

## Open choices for the owner

None of these was decided before. Recommended first.

| Choice | Recommended | Instead |
| --- | --- | --- |
| The address of the app builder | `build.flisk.si/mcp`: its config already calls it the address for people. `mcp.flisk.sh` keeps answering until the Claude directory names the new one | Keep `mcp.flisk.sh` as the published one, and retire the other |
| The address of Helpdock | `helpdock.flisk.si/mcp`, as for the other products | `.sh` |
| The date for Workers | A floor of 2026-11-01 | 2026-12-01: newer, but it switches on the module loader in nearly every Worker at once |
| Node in CI and images (rule 6) | Node 24, supported [until April 2028](https://endoflife.date/nodejs) | Node 22, until April 2027 |

## The rest of the list

"Later" means a proposal of its own, with its own yes. The facts in this part come from the collected list and were not all checked again.

### Rules 5 to 12

| # | Rule | ICE | Where it goes |
| --- | --- | --- | --- |
| 5 | Sign-in at `/auth/start`, return at `/auth/done`, sign-out as POST `/auth/logout` | 432 | Later, a check in `flisk-site`. New sites first. Moving an existing address touches sign-in, so the owner says yes per site |
| 6 | One Node, Bun and Wrangler version, never `latest` | 378 | Later. "Never `latest`" is a Core check in `installs`; the versions are values of the house, and Node is open above |
| 7 | An app stays open when a free limit runs out | 360 | Decided in [ADR 0080](0080-when-a-free-limit-runs-out-apps-stay-open.md), which has no check over all repositories. Later, and hard to see in code without wrong alarms |
| 8 | A new API follows Platform ADR 0022 | 320 | Not here: it is part 5 of ADR 0082, and is being built there |
| 9 | A malformed address answers 400 or 404 | 288 | Later, a Core check in `code-traps`: `decodeURIComponent` on a path with nothing that catches its error. Seen in Fleet's code |
| 10 | One version of each shared package | 270 | Not a check. A producer of the batch that moves a package everywhere, later |
| 11 | A Flisk site signs people in only through login | 224 | Left out until the owner says yes, site by site. Nobody's sign-in is moved because of this ADR |
| 12 | One setting has one name | 216 | Later, a value of the house (`CLOUDFLARE_API_TOKEN`, `FLISK_…`) and a check in `flisk-delivery`. Renaming needs the secret under both names for a while |

### Working rules

| Rule | ICE | Where it goes |
| --- | --- | --- |
| Work that waits stays a draft; open comments and requested changes block a merge | 504 | Drafts and requested changes are covered (ADR 0057, `changesRequested`). For **unresolved comments** we found no check in the merge job. Best next step after the four |
| Check the deploy and the live page before saying "done" | 448 | A rule for agents: `agent-policy.jsonc`, which only the owner changes |
| A test suite that skips tests without saying so fails | 336 | Later, in the `tests` family |
| The same required checks everywhere, and an empty run is not green | 336 | `ruleset-watch` does it for the repositories in its `WATCH` list. Later: more repositories |
| Count the databases before adding one | 294 | Later, in the quota watch, which already looks at the account's limits |
| HTML has a short cache time | 294 | Later, in the `site` family |
| One package has one lockfile | 280 | Later, in `installs`, beside `stale-lockfile` |
| Look for an open fix with the same cause first | 245 | `agent-policy.jsonc`, with the owner |
| An account is known by its GitHub number, not its name | 240 | Left out: it is a change in Learn and Chat, not something that keeps coming back |

### Candidates without a score

| From | Covered already, or part of a rule above | For the agent policy, with the owner | Left out, and why |
| --- | --- | --- | --- |
| Platform | Sign-in links only through `flisk-session.js` (`shared-files`); shared header and footer (`site-chrome`). That a page's security policy allows them is a possible addition there | | |
| flisk-cli | One shared footer (`site-chrome`) | A release records who approved it | Open the live language address before translating; check a contributor's runs and rebuild: advice for one project |
| Chat | | One project owns each approval; keys come from the secrets repository, never from the owner; records in UTC, messages in local time | A budget for live AI tests; a dated table of providers' sign-in rules: for Chat to keep |
| Learn | Shared copies have one source (`shared-files`, for files that carry the mark) | Schedule a wake-up instead of promising "later"; a live check takes one or two requests | Docs name the exact key type; publish a provider's sizes only after measuring; where decisions about providers live: no machine can judge these |
| flisk.si | Sign-in only from the portal kit (`portal-kit`); templates release themselves (`template-tags`) | | A share for Workers AI and no full table scans: `.github` ADR 0012. One list of allowed models: worth a rule, seen in one place so far. `react` and `react-dom` on one major version: goes with rule 10 |
| Video | Few test requests and static files (`worker-request-budget`); a generator changes only files with its mark | Read `robots.txt` and the terms before automated requests; reload fully and wait before judging a page | Scheduled jobs start from Cloudflare: GEL's heartbeat does it for the merge job, others decide themselves. Content in the path, not the query: videos ADR 0004. Merged branches delete themselves: a GitHub setting, not a check |
| Code | | A public release has its own card; decisions on cards; one thread owns each request; say "not tried on Mac" | How to publish from the Mac, merging bundle changes one at a time, when the Mac job runs: for Code's own `AGENTS.md` |

The list also names five things that need no new rule: the login address, the shared sign-in file, the shared header, the language choice and who may message whom. Ten of the 21 copies of
the sign-in file were one version behind. The next pin bump brings them up to date.

Risk is not in the list: nothing from it had arrived. Private repositories were not read.

## Alternatives

- **Fix the differences once and add no check.** Cheaper today. But each copy was right once, and the next Worker starts from an old one.
- **Write the values into the checks.** Fewer files, but a stranger who runs GEL gets our addresses, which ADR 0082 has just taken out.
- **Keep login's list as a copy in GEL.** No request at run time. The copy would be a second list that goes stale, which is the fault this ADR is about.
- **One date for every Worker, exactly.** Easier to explain, but at 2026-11-01 it moves seven Workers back, and at 2026-12-01 it takes 58 across the change of the module loader.
- **All twelve rules at once.** Four of them touch sign-in, secrets or the owner's choices, and a reviewer could not read it.

## Consequences

- A shared value changes in one place, and the reports show who still has the old one.
- `login-listed` depends on a live answer, so the same commit can give another result on another day. It reports only, so nothing turns red.
- The first runs give findings in most Workers, because 35 of 60 are below the floor. The producer clears 33 of them.
- Somebody has to raise the floor and the version list. Without that they grow old like the copies did.
- To take a check back: set it to `off` in the house. No repository has to change.

# Endowment: GEL

**Status:** no repo has a result yet. Nothing here is measured. The thresholds are provisional.

**Claim:** after first use, the user owns something of their own, and keeps it. People value a thing more once it is
theirs, so a visitor who got something before any signup or payment has a reason to come back. Why this is its own
check and not part of the north star: [ADR 0011](../adr/0011-endowment-is-its-own-measure.md).

## Method

Flisk Analytics is cookieless. A visitor is a hash that changes every day, so GEL cannot follow one person across days.
The check counts owned things, not people. It reads two numbers:

- **Endowed share** = `endowed / visitors`. Of the visitors in the window, how many got something of their own before
  any sign-in wall. Flisk Analytics counts a daily hashed visitor as endowed when it sent the custom event `owned` at
  least once, and sums the days.
- **Kept rate** = `kept / owned_aged`. Of the owned things made at least `kept_after_days` ago, how many are still alive
  or used. The product counts this from its own store. GEL itself has no website to count, so it counts from GitHub
  (see [GEL's own numbers](#gels-own-numbers)).

## Turn it on

Add an `endowment` key to `docs/gel.json`. The guard applies only when the key exists.

```json
"endowment": {
  "owned": "a docs/gel.json with the repo's own frozen baselines",
  "given_at": "first run, before any signup or payment",
  "url": "https://analytics.flisk.si/api/endowment?site=<site>&event=owned&days=30"
}
```

`owned` and `given_at` are required and need at least 3 words each. `owned` says what the user owns after first use.
`given_at` says when they get it. The optional keys and their defaults:

| key | default | meaning |
| --- | --- | --- |
| `url` | none | the Flisk Analytics link the scheduled run reads |
| `measure` | none | a shell command that writes the result file; wins over `url` |
| `result` | `docs/endowment.json` | the measured file |
| `max_age_days` | 30 | an older measurement does not count |
| `min_visitors` | 20 | with fewer visitors the endowed share is not judged |
| `min_owned` | 10 | with fewer aged owned things the kept rate is not judged |
| `kept_after_days` | 28 | what "aged" means; the measure fills `owned_aged` with this |
| `min_endowed_share` | 0.1 | provisional |
| `min_kept_rate` | 0.3 | provisional |
| `judge_after` | none | a date (`2027-01-20`); before it the endowed share is published but not judged |

An archived repo and a repo with no `docs/gel.json` pass.

The [Ensure endowment workflow](../../.github/workflows/ensure-endowment.yml) does this for each repo listed in
[pilots.json](pilots.json): once the repo is ready, it opens a pull request that adds the key and the weekly caller.
Ready includes that the code sends the event. Visitors from before the site sent it count as visitors and can never
count as endowed, so for the first `days` window the share reads too low. The job then adds `judge_after`, one window
ahead: the numbers are published from the start and judged once the window is full. A repo that turns the check on
without this job should set `judge_after` the same way.

The [Bump GEL pins workflow](../loops.md) moves the pin in the caller together with the pin in `gel.yml`.

## Send the event

Site owners send the event from the page, using Flisk Analytics' custom events. In code, at the moment the user gets
their own thing:

```js
window.flisk('owned');
```

Or in markup, on the button that creates it. This counts the click, not a finished creation, and counts nothing for a
visitor with Do Not Track or Global Privacy Control, so prefer the code call:

```html
<button data-flisk-event="owned">Make my own</button>
```

Send it once the user owns something, and before any sign-in wall. An event that fires only after signup measures the
wall, not the gift.

## Measure

Nobody runs this by hand. The scheduled [endowment workflow](../loops.md#endowment-measured) runs
`gel endowment --measure --publish`. It takes the source from `docs/gel.json` (`measure`, else `url`), pushes the result
to the `endowment` branch, and the guard reads the newer of that copy and the committed file. A missed minimum is
published and the run fails. A run that measured nothing publishes nothing.

The endpoint answers `{site, event, since, days, visitors, endowed}` and only the site owner can read it. GEL takes the
key from `GEL_ENDOWMENT_TOKEN`, which the workflow fills from its `measure_secret`. It sends the key as a Bearer header
over https (plain http only to localhost) and never writes it to a file.

Other options of the command: `--url` or `--file answer.json` name the source on the command line instead of
`--measure`, `--write` names the file, `--merge` keeps the other entries already in the result file, and `--json` prints
the result as JSON. The file has one `measuredAt`, so an entry kept by `--merge` looks as new as the fresh one.

## Supply owned_aged and kept

Flisk Analytics cannot see the product's store, so it never answers `kept`. The product counts it in its `measure`
command and passes it to GEL with `--owned-aged` and `--kept` (example in
[docs/loops.md](../loops.md#a-product-with-its-own-store)).

`--owned-aged` is the number of owned things made at least `kept_after_days` ago. `--kept` is how many of those are
still alive or used. These flags win over values in the file or the answer. Without them the entry has no kept rate and
the guard judges the endowed share only.

## GEL's own numbers

`endowment.measure` in GEL's `docs/gel.json` runs `scripts/endowment-github.mjs`, and
[endowment-measure.yml](../../.github/workflows/endowment-measure.yml) runs it every week. It counts public repos of
other owners, not forks: `visitors` use GEL in a workflow, `endowed` have a `docs/gel.json`, `owned_aged` were first
seen with one at least `kept_after_days` ago, and `kept` still use GEL and still have it. The first-seen dates are in
`docs/endowment-seen.json` on the `endowment` branch.

## Result file

```json
{"measuredAt": "2026-12-21T10:00:00Z", "entries": [
  {"event": "owned", "days": 30, "visitors": 480, "endowed": 120, "owned_aged": 40, "kept": 22,
   "source": "https://analytics.flisk.si/api/endowment?site=x&event=owned&days=30"}
]}
```

The numbers above only show the shape. They are not a measurement.

## What fails

- `owned` or `given_at` missing, or under 3 words.
- The result file missing, not valid JSON, with no entries, or with no valid `measuredAt`.
- `measuredAt` older than `max_age_days`, or more than a day in the future.
- An entry with bad numbers: a negative number, `endowed` over `visitors`, or `kept` over `owned_aged`.
- `visitors` at least `min_visitors` and `endowed / visitors` under `min_endowed_share`.
- `owned_aged` at least `min_owned` and `kept / owned_aged` under `min_kept_rate`.

Few visitors or few aged owned things is not a finding. No data yet is an honest number.

## Grades

`gel grade` gives one grade: bad, passed, good, high or super high. No `endowment` key means no grade.

| grade | when |
| --- | --- |
| bad | a finding |
| passed | no finding, and the endowed share is not judged yet (too few visitors) |
| good | the endowed share is judged and met |
| high | the kept rate is also judged and met |
| super high | high, measured within 7 days, and both numbers at least 1.5 times their minimum |

## Limits

- It is a stand-in for the feeling of ownership, not the feeling. A visitor can own a thing and not care about it.
- It counts things, not people. One person with five things adds five to the kept rate.
- Few visitors means no judgment. The endowed share needs `min_visitors` visitors in the window.
- The kept rate needs the product's own store. A site that has none has no kept rate.
- The GitHub count is built for GEL only. It sees public repos, and only what code search finds.
- The thresholds are provisional. `min_endowed_share` 0.1 and `min_kept_rate` 0.3 are starting guesses. Two pilots set
  the real values.

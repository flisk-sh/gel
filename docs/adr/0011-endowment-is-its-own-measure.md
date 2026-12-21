# 0011. Endowment is its own measure, with its own guard, key, result file and command

Date: 2026-12-21. Status: superseded by [0012](0012-endowment-is-a-landing-page-visit.md).

## Context

People value a thing more once it is theirs. That is the endowment effect. A product can use it on purpose: give the
visitor something of their own on the first run, before any signup or payment, and a visitor who leaves loses it.

GEL has no check for this. It has `north-star` (one measured headline number), `product-brief` (six plain questions),
`click-map`, `five-second-test` and others. None of them asks whether the user leaves owning something.

The tool that measures it has a hard limit. Flisk Analytics is cookieless: a visitor is a hash that changes every day,
so it cannot follow one person from day 1 to day 28. A person-level retention number is not available.

## Decision

Endowment is a separate product check. It has its own guard (`endowment`), its own key in `docs/gel.json`
(`endowment`), its own result file (`docs/endowment.json`) and its own command (`gel endowment`). The guard applies
only when the key exists, like `click-map`. It gets a grade in `gel grade`.

It is not part of `north_star`. The north star answers "does the product deliver value". Endowment answers "does the
user leave owning something they would lose by leaving". A product can pass one and fail the other, so each needs its
own number, its own target and its own date.

It counts owned things, not people:

- endowed share = endowed / visitors. Of the visitors in the window, how many got something of their own before any
  sign-in wall. Flisk Analytics counts it from a custom event such as `window.flisk('owned')`.
- kept rate = kept / owned_aged. Of the owned things made at least `kept_after_days` ago, how many are still alive or
  used. The product counts this from its own store. A repo with no website would count it from GitHub.

The thresholds (`min_endowed_share` 0.1, `min_kept_rate` 0.3) are provisional. Two pilots set the real values.

## Alternatives

- Extend `north_star` with an endowment field: it mixes two questions in one number, and a repo that has a north star
  but no owned thing would be judged on something it never claimed.
- A field in `product-brief`: the brief holds one measured number per plain question. The endowed share and the kept
  rate are two numbers with their own windows and their own minimum counts.
- A person-level retention number (the share of people who come back and still own the thing): rejected. Flisk
  Analytics is cookieless, so it cannot follow a person across days. Adding a visitor id would break the reason people
  use it.

## Consequences

- The measure counts owned things, not people. One person who makes five things counts five times in the kept rate.
  It is a stand-in for the feeling of ownership, not the feeling.
- The thresholds are provisional until two pilot repos have a result. Until then a repo that opts in is judged on a
  guess, and the docs say so.
- The kept rate depends on a count the product supplies (`--owned-aged`, `--kept`, or a `--file` that carries them).
  A product with no store of its own has no kept rate and is judged on the endowed share alone.
- Few visitors or few aged owned things is not a finding. No data yet is an honest number, so the grade is `passed`,
  not `bad`.
- `lib/config.mjs` gains the `endowment` key in `CONFIG_KEYS`, and `lib/grades.mjs` gains the grade, so this ADR also covers the
  `adr_required` rule for that file.
- The analytics side needs a new endpoint, `GET /api/endowment`, in flisk-sh/analytics. It returns counts only.

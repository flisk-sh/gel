# 0127. GEL adds what an open source repository needs

Date: 2026-12-29. Status: accepted.

## Context

On 2026-12-29 the open source score of flisk-sh on Cilytics was 79 of 100. Six public repositories had no licence file, so nobody
could reuse their code. 39 of 118 had no topics. Many were marked down for a missing CONTRIBUTING or SECURITY that GitHub already
shows on them, from the organisation's `.github` repository. The licences were added by hand that day. No GEL job would have done it:
`repo-health` only reports, it runs only where GEL is installed, and `voto` did not run GEL.

## Decision

- One daily job, `Open source basics` (`scripts/open-source.mjs`), looks at every public repository of the organisation that is not
  archived and not a fork, with or without GEL.
- **Topics and description** are written through the API, only where GitHub has none. What a person wrote in
  `house/flisk/topics.json` comes first. Otherwise they come from the repository's own files: packages, `package.json`, README.
  No model writes them.
- **The link** goes in two places on every repository: the Website field where that is empty, and the end of the description. The text
  before it stays, and one that ends with an address keeps that. The link is the Website field, else `"site"` in
  `house/flisk/topics.json`, else the custom domain in the Wrangler config. A template or an example has `https://flisk.si`. A link that is new to the
  Website field has to answer first. A bot check counts as an answer for a host in `lib/fixer-sites.mjs`, the list of live sites.
  A Website that a person set stays. Only one that `"was"` in the house list names is replaced by `"site"`. (The first version left out templates, examples and descriptions
  with a link in the middle. The owner asked for the link on all of them the same day.)
- **A missing licence** is a pull request on `gel/licence` with the text of GEL's own LICENSE. Where `package.json` already names that
  licence, the merge job lands it. Where nothing names a licence, it carries `hold` and waits for the owner. A closed one is a no and
  is not opened again. A repository whose `package.json` names another licence is left to a person.
- **CONTRIBUTING and SECURITY** come from the organisation, so the Flisk house sets `repo_health.inherit` for both.

## Alternatives

- **Merge every licence without asking.** Rejected: a licence cannot be taken back from people who already use the code.
- **A fixer for `repo-health`.** Rejected: it reaches only repositories that run GEL, and cannot write topics.
- **Copy CONTRIBUTING and SECURITY into each repository.** Rejected: one copy in `.github` cannot go stale in 118 places.
- **Put it in the batch.** Rejected: a licence waits for a person, and would hold every other change.

## Consequences

- A new public repository gets topics and a licence request within a day.
- Topics need the App's Administration right. The personal token that stands in for the App lacks it, so such a run fails and says so.
- A derived topic can be plain. A better one goes on GitHub or in `house/flisk/topics.json`; GEL never replaces what is there.
- `repo-health` no longer reports a missing CONTRIBUTING or SECURITY in flisk-sh. If `.github` lost those files, it would not notice.

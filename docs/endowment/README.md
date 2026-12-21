# Endowment

People value a thing more once it is theirs. The check asks: **does a visitor get something of their own, and keep
it?** What that thing is depends on the product, so a repo picks how it is checked:

| Product | Unit | Checked by |
| --- | --- | --- |
| chat | saved chats | a visit of the landing page, and the count from analytics |
| pages | pages by visitors | a count from the repo's branches |
| web app with an input | what is typed | a visit of the landing page |
| MCP server | MCP calls | a count, once the server records its calls (the hosted flisk-sh servers do) |

## The visit

`gel endowment` opens the page in a fresh headless Chrome (so: logged out) at phone size, types into the first text box,
presses Enter or the send button, closes the tab, opens the page again and looks for what it typed: saved in the
browser, in a cookie, or shown on the page. No analytics and no key.

```bash
npx github:flisk-sh/gel endowment --url https://example.com/
```

It finds nothing of the visitor's own when:

- there is no box a logged-out visitor can type into (an email or password box asks who they are first, so it does not count);
- what they typed is gone on the return visit.

A visit sends one real message to the site. The check blocks the Flisk Analytics script, so it is not counted as a visitor.

## The count

`count` is a link that answers `{"made": N, "kept": M}`, or a command of the repo that prints that on its last line.
`kept` is optional, and the product says what it means. Nothing made is a finding; `kept` is reported, not judged.
A link that needs a key gets the workflow's `measure_secret` as a bearer token.

## Turn it on

In `docs/gel.json`:

```json
{ "endowment": { "url": "https://example.com/", "unit": "pages", "count": "node scripts/endowment-count.mjs" } }
```

| Key | Default | Meaning |
| --- | --- | --- |
| `url` | none | the landing page to visit; `url`, `count` or both |
| `unit` | none | what `count` counts; required with `count` |
| `count` | none | link or command that answers `{"made", "kept"}` |
| `type` | a random text or address | what to type, when the page needs something real (a real website address, say) |
| `result` | `docs/endowment.json` | where the visit is kept |
| `max_age_days` | 30 | an older visit does not count |

Call [`endowment.yml`](../../.github/workflows/endowment.yml) on a schedule (see "Endowment" in [loops.md](../loops.md)).
It publishes each visit to the `endowment` branch, where the guard reads it.

The [Ensure endowment workflow](../../.github/workflows/ensure-endowment.yml) does both for each repo listed in
[pilots.json](pilots.json), with the guard on `report`.

## Later

What happens after sign-in (does the user keep what they made, and come back to it) needs counts from analytics. It is
not part of this check.

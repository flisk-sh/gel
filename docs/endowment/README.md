# Endowment

People value a thing more once it is theirs. The check asks one thing about your landing page: **before any sign-in,
does a visitor get something of their own, and is it still there when they come back?**

## How it is checked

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

## Turn it on

In `docs/gel.json`:

```json
{ "endowment": { "url": "https://example.com/" } }
```

| Key | Default | Meaning |
| --- | --- | --- |
| `url` | required | the landing page |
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

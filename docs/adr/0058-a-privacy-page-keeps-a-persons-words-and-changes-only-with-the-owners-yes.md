# ADR 0058: A privacy page keeps a person's words, and changes only with the owner's yes

- Date: 2026-12-25
- Amends: ADR 0021

## Context

GEL writes `PRIVACY.md` from facts in the code. A marker, `gel:privacy facts=<hash>`, says which facts. When they change, GEL wrote the
whole page new and its pull request merged itself. A page without the marker is a person's and is never touched.

People also add words to a page that has the marker. Those were lost at the next change of facts:

- flisk-sh/videos#69 (2026-12-25) dropped the paragraph on what the watch history is for, how long it stays and how to delete it. In its
  place came "stays on the device until cleared", which is not true: the list is kept for 30 days. It merged 55 seconds after it opened.
- flisk-sh/bot#101 (2026-12-24) dropped the section on what a lab keeps about a person.

## Decision

1. **A person's words stay.** The page ends with a comment, `gel:wrote`, that holds a short hash of each line GEL wrote. Only those lines
   are replaced. All other lines go into the new page, in their section; a heading GEL does not write stays with all that is under it.
2. **A person's line wins** over GEL's line about the same table, cookie or host. GEL's line on browser storage leaves out a key that the
   person's words name, so the page does not say two things.
3. **A page from before that comment** is read by the shape of its lines. When in doubt a line counts as a person's.
4. **Every pull request of this fixer is a draft** in every repository, with the line `Waits for: the owner, to approve the new privacy
   text` (ADR 0057). What a page promises about people's data is not a robot's decision.

The same draft rule covers one more change: removing the pinned npm from flisk-cli's release job (ADR 0043). A fixer lists such
repositories in `waits`.

## Alternatives

- Only the draft, without 1 to 3: the owner would have to spot missing words in each change, and put them back by hand.
- Stop at the first line a person wrote: the facts on that page would go out of date, and the guard would report it for ever.
- Compare with the last version GEL committed: the fixer clones only the last commit, and a merge can mix GEL's and a person's lines.

## Consequences

- A person's sentence can go out of date when the code changes. GEL keeps it, and the owner reads the page in the draft.
- An old page can keep a line of GEL's that no longer holds, mostly under "What is public", because its shape is that of any sentence.
- Privacy pages change more slowly: each one waits for the owner.

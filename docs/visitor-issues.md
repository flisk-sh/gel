# How to fix what a visitor ran into

The cloud task "Flisk: fix red default branches" reads this file in every run ([ADR 0064](adr/0064-gel-fixes-what-visitors-run-into.md)). An entry of `visitor-issues.json` has
`repo`, `site`, `code` (the kind), `what` (the button's event name), `path` (the page; `*` stands for a part that is hidden), `people`, `times`, `last` and `status`.
Without `people` and `times` it is older than a week or a page of one visit, and `last` is only the day.

## For every issue

1. **Find the button.** Search the repository for the event name in `data-cta`, `data-flisk-event` and `flisk('...')`. The page can come from a template that many pages share, so
   look at which pages get it. A menu, header or footer that the repository does not have comes from the shared bar in flisk-sh/flisk.si.
2. **An entry can be 30 days old.** Read what merged in the repository after `last`. A page or button that was changed since is often repaired already.
   Then see on the live site that it works, and write that down.
3. **See it on the live site first.** Fetch the page and read the button as a visitor gets it: where it goes, what its script does. Load a page once; do not crawl
   the site, because every request counts against the account's daily limit. If the site answers with a browser check, do not work around it: read the code that makes the page, and its tests.
4. **If it works there, change nothing.** It was fixed since, or it never was a fault. Write that down (last section).
5. **Fix the cause, small.** Do what the button says. Keep its text, look, place and event name, so that analytics can see whether it helped.
   Do not redesign a page, change a price, a promise or a legal text, or take a button away. If only that would help, the verdict is `needs-owner`.
6. **Add a test that fails without the fix**, in the repository's own style, on what the visitor gets: the built page or the answer of the Worker.
7. If the entry has `again`, that pull request did not help. Read it first and look for another cause.

## The kinds

### failed

The page itself reported that something failed (`..._fail`, `..._error`, `..._stuck`).

- Find where the event is sent and what leads to it: an answer that was not OK, a time-out, a browser that lacks something, an input we refuse.
- A `_stuck` button is a person who says that a step of a guide did not work for them. Run that step as it is written. The guide or the product is wrong.
- The cause is often another service. If that service is ours, say so and name its repository. If it is a used-up daily limit, tell the visitor so in plain words.
- Never hide the event or the message.

### button_goes_nowhere

The same page opened again within three seconds of the press.

- **A link to the page it is on.** Seen on December 19, 2026: "Start free" in the menu of flisk.sh went to `/docs/quickstart/`, also on the quickstart. The fix: on that page the button
  goes to the part where the person can start (`#install`).
- A link to `/` or to `#something` that is not on this page. Point it to the page or part it promises.
- A form or button without its script: the script failed to load, or runs after the press. Make it work without the script, or wait for it.
- A button that works only after something else has loaded, for example a demo in a frame. The press is lost, and the person opens the page again. Keep the press and do it
  when the other part is ready.
- A page that sends the person back, because they are not signed in or something is missing. Say what is missing instead.

### pressed_again

Three presses or more within two minutes on one page.

- The button works but shows nothing. Show at once that it was heard: a changed text ("Copied", "Sending…"), a disabled state while it works, then the result or the fault.
- The result is out of sight, for example below the screen on a phone. Bring it into view.
- It does nothing in some browsers, for example copying to the clipboard. Give a way that works there.
- A control that people press many times on purpose, such as next, play or a step of a demo, is no fault: verdict `works`.

### page_again

Three visits or more opened one page four times or more within 15 minutes, or one visit opened it 7 times or more. The second kind has no numbers in the list. After a look the page rests for
14 days. From one visit it is only a hint: with nothing to name, the verdict is `unclear`, and that is a good answer.

- Read the page as somebody who has to do what it is about. What do they need next, and is it there, near the top, as a link or a command to copy?
- One address for many things, such as `/watch?src=...`: analytics does not see the part after `?`, so five films look like one page. Put it in the path.
- The page had one address for many things at the time of `last`, and has several now: verdict `works`. Seen on `/watch` of videos.flisk.si, December 22, 2026.
- A list or a search result that people come back to is no fault: verdict `works`.
- Change something only when you can name what is missing. Add the missing link or command. Otherwise the verdict is `unclear`.

### looked_for_help

Three people or more went from `path` to the help page `what`.

- Compare the page with the questions of the help page. If one answer belongs on the page, put it there in one or two sentences, with a link to the rest.
- Otherwise the verdict is `unclear`.

### nothing_stored

Analytics answers, but no visit, click or event was stored on any of our sites for much longer than the quiet times of the week before, 10 to 18 hours ([ADR 0070](adr/0070-gel-notices-when-analytics-stores-nothing.md)). `last` is the hour of
the last one, or `null` when there was none for 7 days. Every visit is lost until this is fixed, so do it before the other issues. There is no button to find: skip the first section.

1. Ask `https://analytics.flisk.si/api/issues` once. If `lastStored` is newer than `last` in the entry, it works again: change nothing, verdict `works`.
2. Read what merged in flisk-sh/analytics in the hours before and after `last`, first in `src/ingest.js`. If a merged pull request already repairs it, wait for the next run: verdict `works`.
3. Compare the record that `handleBeacon` writes with the limits of Analytics Engine: at most 20 blobs, 20 doubles and 1 index. It drops a record over a limit and tells nobody. On December 26, 2026
   a 21st blob stopped everything for 11 hours, with every page and `/health` at 200.
4. Then follow a visit from the page: `a.js` and `h.js` load, they post to `/e` or `/_f/e`, and `handleBeacon` reaches `writeDataPoint`. Look for a rule that takes everybody for a bot, for the owner
   or for over the daily limit. An answer of 204 proves nothing: the beacon gives it also when it stores nothing. Do not send visits to the live site to try it.
5. Reading can be at fault too: a rule that hides visits and now hides all of them (`runSql` in `src/stats.js`).
6. The fix needs a test that sends a visit through `handleBeacon` and fails without it. If the cause is outside the repository, such as a fault at Cloudflare, the verdict is `needs-owner`.

## When there was nothing to change

Write `<id>.json` to the branch `visitor-looks` of flisk-sh/gel: `{"at":"<UTC time as 2026-12-25T20:00:00Z>","verdict":"works"}`. The verdict is one of:

- `works`: tried on the live site, and it does what it says
- `needs-owner`: the cause is clear and the fix is a choice for the owner
- `unclear`: looked, and found no cause

The issue then rests until a visitor meets it again (`nothing_stored`: for 6 hours; `page_again` and `looked_for_help`: for 14 days). Say the reason in the last lines of the run, not in the file: analytics shows only these words.

## What we learned

Add one line here, in a pull request to flisk-sh/gel, when a fix taught something that is true for more than one site. At most one a run.

- December 25, 2026: "the home page was opened 15 times" was a person who searched for films. Analytics no longer counts the home page.

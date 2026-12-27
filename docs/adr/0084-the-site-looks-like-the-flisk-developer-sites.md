# 0084. gel.flisk.si looks like the other Flisk developer sites

- Status: accepted
- Date: 2026-12-27

## Context

Fleet, Host, Code and Inference got one look on 2026-12-27: paper background, thin frame lines, large light headings, one phrase in pixel letters
and a first screen that moves. It follows the layout of [treg.to](https://treg.to), and the owner approved it from a mock of Inference. GEL was still a
black page of its own with a violet gradient, and the owner asked for the same look here.

The old page also showed everything at once: 93 guards with their descriptions, two tables of findings we had read by hand, and 13 cards of how it works. A person
who wanted to know what GEL does and how to add it had to scroll past all of that.

## Decision

The home page and the fix score take the shared look. The accent is the green of GEL's own icon. Where the words say that a check was red, they are red.

| Part of the home page | What it shows |
| --- | --- |
| First screen | An agent says "all tests pass", the GEL shield in 3D, and a line to each of the five guards in the bench |
| Guards | All of them, by group. The first group is open, the rest open with a click, or with a link such as `/#dead-links` |
| Real pull requests | One dot for each pull request we read, and the count as a receipt |
| Bench | Planted defects GEL caught, next to the repositories whose own CI has a tool for it |
| Limits | What GEL misses, its false alarms, and what it cannot see. It stays as prominent as the bench |
| How it works, install | Guard, eval, loop and the lanes; four ways to run it |

Rules:

- Numbers come from the files in this repository (`homeFacts` in `site/build.mjs`). The example lines on the first screen are what the guards print, and a test runs them.
- Nothing that is only planned is on the page. The split into Core and House (ADR 0082) goes there when it is built.
- The header and footer are the shared `bar.js` and `footer.js`.
- The page works without script. The 3D mark (three.js r128, MIT, 600 KB before compression) loads after the page, and not on a data saver.
- With `prefers-reduced-motion` nothing moves by itself.
- We take layout ideas from treg.to, not its text, pictures or code.

## Alternatives

- New colours on the old layout. Less work, but the length of the page was the larger problem.
- Keep the ball of 231 dots in the first screen. It looked good and nobody could read it as a number. Flat dots in reading order can be counted.
- Keep the two tables of findings read by hand. They answer a question few visitors have, so the page links to `docs/bench/triage.json` instead.

## Consequences

- `site/home.mjs` has the page, `site/home-css.mjs` and `site/style.mjs` the look, and `site/public/assets/` the motion. A new guard still needs only its card (since ADR 0082, step 3: `guards/<name>/check.json`).
- The 3D library, the motion and the pixel font are copies of what Host uses. A change to the shared look has to be made on each site.
- To go back, revert the pull request. No address changed.

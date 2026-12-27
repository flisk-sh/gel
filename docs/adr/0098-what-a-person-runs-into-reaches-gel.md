# 0098. What a person runs into reaches GEL

Date: 2026-12-27. Status: accepted. The owner said yes to the part about the browser on 2026-12-27, because it records something new. Extends [ADR 0048](0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md) and [ADR 0081](0081-an-error-from-traces-is-settled-only-when-it-stays-away.md), whose path to a fix stays.

## Context

The owner asked that whatever goes wrong for a person in our apps, above all while doing the labs of Flisk Learn with Fleet and the other Flisk tools, is caught in Flisk Traces and fixed by GEL. We looked on 2026-12-27:

- Only failures on a server arrived: from the Workers that send rows, and from Cloudflare's own error log. Nothing that breaks in the browser.
- In Learn, a failed check was reported only for a step that names a Flisk product: 15 of 117 steps that run on a Fleet computer. 9 more run the Flisk CLI and reported nothing.
- When a Fleet computer did not answer, Traces got "a request failed with 502" and no cause.

## Decision

1. **A lab failure is reported with its cause** (flisk-sh/learn#239): a step that runs the Flisk CLI or a Flisk address counts like one that names its product, and a computer that does not answer says which call and which status. Nothing new about a person is recorded.
2. **The shared reporter can take errors of the browser** (`templates/shared/trace/trace.js`), off until an app asks with `browser: true`: an error of the app's own script or a promise that nobody caught. A report is the type, the message only when all of it is one of the browser's own sentences around names from the code (any other can hold typed words, so it is left out), file and line, and the first part of the path. Same origin only, at most 10 a minute, kind `unexpected`, so it can never cause a revert.
3. **An app turns it on only with the owner's yes and a sentence in its privacy text.**
4. **Not recorded:** what a person typed, their answers or score in an exam, commands they typed in a lab. A wrong answer is the person's result, not our fault.

## Options

| Option | Good | Bad |
| --- | --- | --- |
| **A switch in the shared reporter (chosen)** | One file for every app, no new service or key | Strangers can send made-up rows. They are capped, cleaned, and data to the fixer |
| A third-party error service | More detail | Sends visitors' data elsewhere, and can cost money |
| Report every failed check of a lab | Misses nothing | Most are the learner's own mistake, and would take the fixer's turns |

## Consequences

- Errors of the browser have no commit of their own in the page, so they are not tied to a deploy.
- A fault that only shows as a wrong screen, with no error, is still found only by the visitor issues ([ADR 0064](0064-gel-fixes-what-visitors-run-into.md)) or by a person.

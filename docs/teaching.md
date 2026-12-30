# How to teach GEL

GEL calls no model. It knows what somebody wrote down: a check, a fixer, a line in a list, or a guide that the cloud fixer reads. So a mistake is only finished when GEL knows it too. This page says how to get from one repaired mistake to that. The files for each piece are in [adding.md](adding.md).

## The short version

1. See the mistake yourself, and find its cause.
2. Repair it, with a test that fails without the repair.
3. Give the kind of mistake a name, and count where else it is.
4. Pick the strongest lesson that is still always right.
5. Prove the lesson on the code from before the repair and from after it.
6. Let it report in two repositories first.
7. Look again when it has run.

## 1. See it before you teach it

A lesson from a guess spreads the guess to every repository. Get one of these first:

- a test that fails;
- the wrong answer of the live site;
- for an error in a built page, the place in the source. Check out the commit that the error names and build it. When the file has the same hash as the one in the error, line and column lead to the source.

Do not trust the words of an error alone. "Every free model failed" was once a prompt that was too long and once a busy service.

## 2. Is it a lesson at all?

| What it was | What GEL gets |
| --- | --- |
| A limit was used up, or a provider was down, and the app said so | Nothing in GEL. Traces has to know it as a limit: `src/limits.js` in flisk-sh/traces |
| The same, and the app broke | A repair in the app ([ADR 0080](adr/0080-when-a-free-limit-runs-out-apps-stay-open.md)), then go on here |
| A choice about money, a promise or a design | Nothing. It is the owner's |
| A slip that can happen again | Go on here |

## 3. Name it and count it

Write the kind in the description of the repair, in words with dashes ([ADR 0105](adr/0105-a-fix-says-what-keeps-its-mistake-away.md)):

```
Mistake: key-event-without-key
Keeps: rule event-key
```

Look up the names in `red-defaults.json` on the branch `red-defaults` before you make a new one: two names for one kind are counted apart. Then search the other repositories for the same code. GEL counts too, and puts a kind on the fix list when it comes back ([ADR 0106](adr/0106-a-mistake-seen-twice-goes-on-the-fix-list.md)).

## 4. Pick the lesson

From weak to strong. Take the strongest one that is still always right.

| Lesson | Take it when | Where |
| --- | --- | --- |
| A test of the case | It happened once | the repository |
| A test of its kind: it goes over every place in the repository | It is there twice, or easily could be | the repository |
| A row in a guide | The repair needs judgement, but the way to it is known | [red-checks.md](red-checks.md), [trace-groups.md](trace-groups.md), [visitor-issues.md](visitor-issues.md) |
| A check | It was in two repositories, and a program can see it in the code | `guards/<name>/`, or `house/flisk/<name>/` when only we would want it |
| A fixer | One repair is right in every place the check finds | `lib/fix-<name>.mjs` |
| A shared file | Every repository has its own copy of the same code | `templates/shared` |

- **When a fixer could be wrong somewhere, it leaves that place alone** and says why. If the code cannot tell the places apart, make only the check.
- **A check that finds good code teaches people to ignore it.** Search all our repositories with it before you open the pull request and read every finding.
- **Room is short.** Core holds at most 100 checks. First ask if an existing check can learn it.

## 5. Teach first, then add

Before you add a provider, a product, a site or a source of errors, GEL and Traces have to know how it fails. Otherwise its first bad day comes in as a list of bugs that nobody can repair.

1. **Its limits.** Read its documentation: how much a day, how long an answer may be when you do not say so, how long a call may take. Set each one in the code. Workers AI stops after 256 tokens unless told otherwise.
2. **Its words for "used up" and "down".** Add them to `src/limits.js` in flisk-sh/traces, with a test, so they are not taken for bugs.
3. **Its bad answers.** Test the app with an empty answer, one that is cut in the middle, one that is words instead of data, a refusal and no answer at all.
4. **What the visitor gets then.** The next provider, an older result, or a plain sentence.
5. **What the app reports.** Which call failed and with what status, and nothing a person typed.
6. **Where the errors go.** The app's name and repository in Traces, so a group finds its way to the fix list.

Then add it.

## 6. Prove it

- Two good and two bad cases at least, in `cases.json`. Among the good ones: code that looks like the mistake and is right.
- `replay` in the card, with the commits before and after two real repairs. `gel replay` has to find something before and nothing after ([ADR 0107](adr/0107-a-new-check-finds-the-mistake-it-was-made-for.md)).
- For a fixer, a test that runs the code: it fails before, works after, and what was right gives the same result as before.
- A new check reports and does not block ([ADR 0086](adr/0086-a-new-check-reports-until-somebody-asks-for-more.md)). A new fixer goes to two repositories first ([ADR 0075](adr/0075-a-new-rule-is-tried-in-two-repositories-first.md)).

## 7. Teach an error from Traces

An error takes this way without anybody asking ([ADR 0048](adr/0048-a-bug-travels-from-traces-to-a-merged-fix-by-itself.md)): Trace watch puts its group on the fix list, the cloud task repairs it, and Trace watch waits until the error stays away. You teach that way in three places:

- **A mistake with fixed words** ("exceeded CPU time limit"): a line in `lib/trace-known.mjs` and a row under "Known mistakes" in [trace-groups.md](trace-groups.md). The fix list then names the mistake, and the task starts from the row. A test compares the two.
- **A mistake that a program can see in the code:** a check and a fixer, as above. It is then repaired before the error comes.
- **Something that is true for every error:** the text of that guide.

A person merges every change to a guide, because the task does what it says. Open that pull request as a draft with a line `Waits for: the owner, ...`. Never copy an error's text into this repository: it is public, and strangers wrote parts of it.

## 8. Look again

- Did the error stay away? `trace-watch.json` on the branch `trace-watch` says `done` or puts it back.
- Did the fixer's first pull requests merge as they were? A comment on one is the next lesson: a case in `cases.json` first, then the change.
- Did the scheduled tasks run at all? A task that stopped teaches nobody. The missing run comes in as an issue here.

## An example

On December 30, 2026 a page of Chat threw an error in browsers that fill in saved values. Building the reported commit led to `e.key.length` in a key handler: such a browser sends a key event without a `key`. [chat#1272](https://github.com/flisk-sh/chat/pull/1272) repaired it with a test of its kind. A search found it in [Studio](https://github.com/flisk-sh/studio/pull/108) too, so it became the check `event-key`. `e.key?.` is right wherever the result is only compared, so it got a fixer for those, and that fixer wrote the repair in Studio. The entries of a list also have a `key`, so the check asks first if the function handles keys ([ADR 0134](adr/0134-a-repaired-error-is-taught-to-gel.md)).

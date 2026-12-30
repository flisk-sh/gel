# 0135. What a reviewer finds on Windows is a rule

Date: 2026-12-30. Status: accepted. The owner asked for the reviewer's latest comments to be read, for what they have in common to become rules, and for GEL to repair it by itself.

## Context

The reviews that AK-Lmn wrote from 2026-12-27 to 2026-12-30 were read. One cause came back most: AK-Lmn runs the tests on Windows, and CI does not. Change requests and notes on approvals named a file URL used as a path, a temporary folder split on `/`, a fixed `/usr/bin/git`, an unquoted `C:\Program Files\nodejs`, a test that expects `python3`, and retry commands that need a POSIX shell.

Two of them have one right repair that a program can see:

| Comment | Code | Elsewhere |
| --- | --- | --- |
| [traces#119](https://github.com/flisk-sh/traces/pull/119) | `new URL("..", import.meta.url).pathname` in a `bun:test` file | chat, grow, ship, browser |
| [code#750](https://github.com/flisk-sh/code/pull/750) | `dir.split("/").pop()` on a folder from `mkdtempSync` | fliskos |

`file-url-path` should have found the first one. It read only files that import a Node module, and that file imports `bun:test`.

## Decision

- `file-url-path` also reads a file that imports `bun` or `bun:*`, or calls `Bun.`. Its fixer is unchanged.
- `path-split` is a new check with a fixer. It reports `.split("/")` only on a value that the same file shows to be an operating system path, and writes `.split(/[\\/]/)`. On Linux and macOS the parts are the same, so its pull requests merge on green checks (ADR 0002).

## Alternatives

- **Run every repository's tests on Windows.** It finds all of them, also the ones no rule can see, and costs about twice the CI minutes in private repositories. That is the owner's choice about money, not a rule.
- **Replace the split with `basename()`.** Right only where the last part is wanted.
- **Report every `.split("/")`.** Most of them cut a URL or `owner/repo`, where `/` is right.
- **Rules for the other comments.** A quoted `process.execPath` was in one repository only, so it is a test there. `python3` and shell commands depend on what the code is for. A test that passes although nothing ran needs a person.

## Consequences

- A repository that lists neither check, and blocks on everything, turns red on a Bun file that `file-url-path` did not read before. The same fixer repairs it, on the pull request too.
- A path that reaches the split through a parameter is not seen.
- Core has 99 of its 100 checks.

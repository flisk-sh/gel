# 0129. GEL changes the words a person reads

Date: 2026-12-29. Status: accepted. The owner asked that GEL fixes mixed words itself and does not only warn.

## Context

`mixed-words` ([ADR 0128](0128-one-thing-has-one-word.md)) warns when one thing has two names. Somebody then has to rename it in every repository. A name in code, a column and an address have users that GEL can't see, but "Log out" on a button has only a reader.

## Decision

- **The glossary says what GEL may change.** `_Fix_: log out` under **Sign out** means: change this phrase. It counts as avoided too. Without that line GEL only reports, so "API token", which is mostly another service's, stays for people. A new automatic fix is one line there and no code.
- **Only text that a person reads**: a label, or the start of a sentence in a string or in markup (`lib/visible-words.mjs`). Not a name in code, an address, a comment, a document or the middle of a sentence, and no other language: "Log in om" is Dutch.
- **Everywhere or nowhere in a repository.** A text can be the key of a translation, and a test can ask for it. Both change with it. If the program compares the text with something, or a JSON or YAML file holds it, it stays and the pull request says why.
- **The guard finds the same places by the same function**, without a pair: a site that only says "Log out" is wrong too.
- **It merges itself on green checks**, after the repository's own build and tests passed with the fix ([ADR 0076](0076-a-code-fix-runs-the-repositorys-own-checks-before-it-opens.md)) and after two repositories proved it ([ADR 0075](0075-a-new-rule-is-tried-in-two-repositories-first.md)).
- **Code search finds the repositories**, by the phrases in the glossary: the nightly counts are made without the shared glossary.

## Alternatives

- **Rename code and addresses by rule as well.** An old link or a client of the API would break with every check green. Those changes are made by hand, with redirects.
- **Let a model rewrite the texts.** It can also change what a sentence says, and nobody would read each one.
- **Change every use of the phrase.** "The log in Ship" is a log.

## Consequences

- This changes what a page says, so it goes further than [ADR 0002](0002-fixers-only-rewrite-what-keeps-behaviour.md): the glossary is the approval. Undo it by reverting the pull request and taking the line out of the glossary.
- Tried on 120 public repositories with "log in" and "log out": 44 texts in Chat, flisk-cli and flisk.si, all right, and none in the 40 Dutch texts beside them.
- A phrase in the middle of a sentence is not found.

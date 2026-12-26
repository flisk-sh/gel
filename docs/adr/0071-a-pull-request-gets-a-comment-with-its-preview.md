# 0071. A pull request gets one comment that says where its preview is

Date: 2026-12-26. Status: accepted by the owner, for `odykyi/agentic-comparison` first. The owner asked for the comment, for Flisk Ship as the host, and for "coming soon" where there is no preview yet. How Ship keeps the pages is
[ship ADR 0050](https://github.com/flisk-sh/ship/blob/main/docs/adr/0050-previews-of-pull-requests.md).

## In short

- GEL writes one comment on a pull request and updates it on every push: building, ready with a link, failed, or coming soon.
- GitHub's own machines build the site, without any secret. Ship only keeps the finished pages. Both are free.
- The first version is for websites made of files. Apps with a server, and pull requests from strangers, get "coming soon".

## Context

Netlify comments on a pull request with a link to the site as that pull request would make it. The owner wants the same from GEL, hosted by Flisk Ship. We have no preview environments today.

Two things make it hard:

1. **A build runs the code of the pull request**, and the packages it asks for. On a public repository anyone can open one. If the job that builds also holds a key, the pull request can take that key.
2. **There is no money for it.** The Cloudflare account stays on the free plan (ADR 0019), and all our sites share its daily limits.

## Decision

Two workflows, because the job that runs foreign code and the job that may do something must not be the same one:

| | Build | Publish and comment |
| --- | --- | --- |
| Starts on | `pull_request` | `workflow_run`, after the build |
| Which version of the workflow runs | the pull request's, so its author can change it | always the default branch's |
| Runs code from the pull request | yes | never |
| May do | read the public code | write one comment, and prove to Ship who it is |
| Leaves | the finished pages, as a file | the comment |

1. **What the build leaves is data, never trusted.** The second workflow does not unpack it or run it. It hands it to Ship, which checks every file. It takes the pull request's number and commit from GitHub's
   API, never from the build.
2. **No key to keep.** The second workflow proves who it is with the token GitHub signs for a job, as the ledger does (`ledger/identity.mjs`).
3. **One comment**, found by a hidden mark and by its author, since anyone can write the mark. A result for an older commit is dropped.
4. **What it says:**

   | State | When |
   | --- | --- |
   | Building | the build has started |
   | Ready, with the link | the pages are on Ship |
   | Failed, with the build log | the build failed |
   | Coming soon | it builds, but we can't host it yet: Ship's part is not live, the app needs a server, the pull request comes from a fork, or today's free room is used up. The comment says which |

5. **Forks get no link in the first version.** A link on our domain to a stranger's page can be a fake sign-in page. Later a maintainer can allow one commit; a new push needs a new yes.
6. **Who writes it.** First `github-actions[bot]`, with GEL named in the text. It needs no installation and no new right. The name `flisk-gel` would mean making that App public and installing it on
   the `odykyi` account, and that App can push code and change repository settings. If the name matters, we make a second App that can only write pull request comments.

### Steps

1. The comment in `odykyi/agentic-comparison`, which always says "coming soon" once the build passed. Nothing outside that repository changes.
2. Ship ADR 0050. The comment there gets its link.
3. The two workflows move here as reusable workflows, and the batch job brings them to our own websites. This needs its own yes from the owner.
4. Forks after a maintainer's yes, and apps with a server.

## Alternatives

- **One workflow on `pull_request_target`.** It has write rights and would build the code of the pull request. This is the mistake that leaks keys.
- **Ship builds each pull request on a machine.** It is how Ship deploys a Jekyll site today, on the project owner's free credit. Every push would use that credit, the first build installs Ruby for minutes, and a stranger's code would run on the owner's account. It remains the way for apps with a server.
- **Netlify, Vercel or Cloudflare Pages.** Works today, but it is not Ship, and each repository would have to be connected by hand.
- **GitHub Pages.** One site for each repository, so a preview would replace the real site.
- **`flisk-sh/live-preview`.** A tunnel to the build machine. The link dies with the job, after 6 hours at most, and a machine is busy all that time.

## Consequences

- A repository needs both workflows on its default branch before the first comment appears: GitHub starts `workflow_run` only from there.
- The author of a pull request decides what the preview shows. A preview is a picture of their work, not a check that passed.
- The first version shows no link at all. Its use is to prove the safe half before anything is hosted.

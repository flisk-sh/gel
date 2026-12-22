# 0019. Tools installed in a Dockerfile, and images that already fail, are fixed by rule

Date: 2026-12-22. Status: accepted.

## Context

After the code-scanning runs of 2026-12-21 and 2026-12-22 six hand-written Dockerfiles kept an open `docker:S6505` alert (an
install that runs dependency scripts). The `docker-hardening` guard named all six lines, and the fixer closed none of them:

- three install a tool with `npm install -g`. The fixer skips global installs, as `install-ignore-scripts` does in a workflow;
- one runs a scaffolder with `npx --yes`, which had no rule;
- two were rewritten, then dropped, because the image does not build with the fix *nor without it*. One stops at a later `RUN`
  that has nothing to do with the install. The other stops at the install itself: its `bun.lock` holds an integrity hash that is
  one character short, so no Bun can read the file and the production image cannot be built at all.

Unlike a workflow, the image is not run by the PR's CI. The only proof the loop has is its own `docker build`.

## Decision

`docker-hardening` also:

- adds `--ignore-scripts` to a global install and to `npx --yes` / `npx -y`, only when the registry says that none of the named
  packages has a `preinstall`, `install` or `postinstall` script. No answer from the registry means no change;
- repairs a `bun.lock` hash that is not a valid digest (a `sha512-` value that does not decode to 64 bytes) with the registry's
  hash of the same name and version. A well-formed hash is never touched, even when it differs: that is what a lockfile is for;
- keeps the install part of a fix when the image already failed before it. The image must have one stage, must stop at the same
  later `RUN` with and without the fix, and only installs above that `RUN` are changed. The build ran them, so they are proven.
  Every other edit to that file is taken back, and the PR says that the image does not build and where it stops.

## Alternatives

- Fix the six files by hand: the next scaffolded repo brings the same lines back.
- Skip the build gate for an image that is already broken: then nothing proves the install step.
- Add `--ignore-scripts` without asking the registry: a tool that downloads its binary in `postinstall` would build and then fail
  when the container starts.

## Consequences

- A dependency of the tool may still have an install script. The registry check covers the named package only; the build covers the rest
  up to the start of the container.
- The fixer needs the npm registry for these rules. Offline it leaves the lines for a person, as before.

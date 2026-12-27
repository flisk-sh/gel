# 0083. An exact version that runs no code may be installed by name

Date: 2026-12-27. Status: accepted.

## Context

`frozen-install` counted every install by name in a workflow, also `npm install --no-save --ignore-scripts playwright@1.56.1`. A workflow that needs one
tool for one step has no package.json to lock, so these findings never cleared and hid the real gaps ([#596](https://github.com/flisk-sh/gel/issues/596)).

The guard is there because an install without a lockfile can bring in a release nobody chose, and that release can run code with the job's token.

## Decision

An install by name passes when both hold:

- every package it names has one exact version: `name@1.2.3`, or `name==1.2.3` for pip. A range, a tag, `4.*` or a requirements file does not count
- the install runs none of the packages' code: `--ignore-scripts`, or `--only-binary :all:` for pip

The guard has a list of options that change neither. With any other option the command counts as unlocked, so it fails rather than passes.

The fixer does not write a lockfile for a folder that has none. Whether one belongs there depends on the image that installs it: Flisk's examples get
theirs from the Flisk release that builds with them, and a Dockerfile that copies only `package.json` ignores a new lockfile. The run log lists
each such folder.

## Alternatives

- Keep counting them: six of the 22 findings on 2026-12-27 were of this kind, and nobody can act on them without adding a package.json for one command.
- Accept an exact version alone: its install script or setup.py still runs with the job's token.
- Ask for hashes: npm has no such option for a name on the command line.

## Consequences

What the named package itself depends on is still resolved on the day. Those packages run no code during the install, but they do run when the tool
runs. A job with a secret in reach should use a package.json and a lockfile.

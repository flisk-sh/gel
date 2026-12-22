# 0018. A downloaded GitHub script is checked before it runs

Date: 2026-12-22. Status: accepted.

## Context

SonarCloud `githubactions:S8482` flags a workflow that pipes a download into a shell. Eleven lines in the org's CI ran
`curl https://raw.githubusercontent.com/<owner>/<repo>/master/<script> | bash` for the same third-party install script: the job
ran whatever that branch held at that second, with the job's token. The `workflow-pipe-to-shell` guard saw them, but nothing
fixed them, so they stayed open.

## Decision

`workflow-pipe-to-shell` is a fixer. For a script on `raw.githubusercontent.com` piped straight into `sh` or `bash`, it
resolves the branch or tag to a commit, downloads the file at that commit, computes its SHA-256, and rewrites the step to
download to `$RUNNER_TEMP`, check the digest with `shasum -a 256 -c`, then run the file. Any other download (another host, a
variable in the URL, a pipe into `node` or `python`) is left for a person. The PR runs the repo's own CI before it merges.

## Alternatives

- Pin only the commit in the URL: the content cannot change, but nothing in the job says what was approved.
- Replace the script with a release download and its checksum file: right for each tool, but not one rule for all scripts.

## Consequences

- A newer script needs a person (or a later change) to bump the commit and the digest together.
- The pinned script may itself fetch the latest release of the tool it installs; that is outside this rule.

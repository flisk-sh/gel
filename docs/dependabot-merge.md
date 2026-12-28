# Merge green Dependabot updates, in any repository

Add `.github/workflows/dependabot-merge.yml`:

```yaml
name: Merge green Dependabot updates
on:
  schedule:
    - cron: "17 6 * * *"
  workflow_dispatch:
permissions: {}
jobs:
  merge:
    permissions: { contents: write, pull-requests: write, checks: read }
    uses: flisk-sh/gel/.github/workflows/dependabot-merge.yml@v1
```

Once a day it squash-merges each Dependabot pull request whose checks all passed. It leaves these for a person:

- a major version, or an update that does not say how big it is
- a change to workflow files
- a pull request somebody else committed to, or one with no passing check

`with: { dry_run: true }` lists what would merge and merges nothing. A merge made with `GITHUB_TOKEN` starts no other workflow, so a deploy or release on push runs with the next push by a person.

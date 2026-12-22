# Follow git's pull and merge settings

Status: Accepted

## Context

GitLantern had its own Pull and fast-forward settings, which overrode git's, so the same repository pulled differently in GitLantern and on the command line.

## Decision

Pull and Merge follow git's settings. GitLantern keeps no setting of its own that overrides one of git's, and when git refuses to choose, GitLantern asks whether to merge or rebase, for that pull only.

## Consequences

The old app settings were dropped and not copied into git config, because that would also change `git pull` on the command line. `merge.ff=false` makes a pull that could fast-forward create a merge commit, as in git.

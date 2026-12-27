# Test every supported git version in CI

Status: Accepted

## Context

GitLantern can use the installed git, from version 2.38 on, and git changes behavior between versions. Rewording an empty commit and stashing a staged binary file differ between 2.43 and 2.56. The CI runners come with only a recent git.

## Decision

Each push to `main` and each pull request runs the `src/main` tests once for each minor version of git from the oldest supported one, with the newest release of that minor version as the installed git. CI builds those versions from git's source on Linux.

## Consequences

A test that depends on the git version has to accept what each version does. A new git release is tested only after it is added to the list in `.github/workflows/ci.yml`. These builds are not tested on Windows or macOS.

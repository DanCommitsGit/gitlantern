# Automate releases with release-please

Status: Accepted

## Context

Tags created with `GITHUB_TOKEN` don't trigger other workflows.

## Decision

Use release-please. The installers build in the same workflow run that creates the tag, and the release stays a draft until all three builds succeed.

Each push to `main` and each pull request builds the Windows, macOS and Linux installers with the same steps as a release, without publishing them.

## Consequences

A build problem on any platform shows up on the push or pull request that causes it, before a release.

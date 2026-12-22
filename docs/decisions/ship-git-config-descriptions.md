# Ship git's config descriptions as a data file

Status: Accepted

## Context

GitLantern is MIT licensed. Git's documentation is GPLv2, and the files under Documentation/config have no other license. The Git settings dialog should explain each setting with git's own words.

## Decision

The descriptions are a separate data file, `resources/git-config-docs.json`, which the main process reads at runtime. It is not compiled into the app's code. The open source notices list it as Git documentation under GPL-2.0-only, and the written offer for git's source covers it.

`scripts/git-config-docs.mts` generates the file from the documentation of the git version that dugite ships.

## Consequences

The file must be generated again each time `dugite` updates git. A test fails when the file's git version differs from dugite's.

Keys that git's documentation lacks have no description.

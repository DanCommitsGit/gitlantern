# MIT license, with a written offer for the included git's source

Status: Accepted

## Context

GitLantern [ships git](ship-git-with-the-app.md), which is licensed under GPLv2, along with programs under GPL, LGPL and permissive licenses. GPLv2 doesn't apply to software that only runs git as a separate program. Anyone distributing the GPL programs must include their source or a written offer, valid for at least three years, to provide it.

## Decision

GitLantern's own code is licensed under MIT.

The app ships [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md), which names the included git build, says where that build's license texts are, links its source, and makes the written offer. The source isn't attached to each release, so the offer is what guarantees it.

## Consequences

The notices promise git's source for three years, but they only link to repositories other people control. So each time `dugite` moves to a new git version, the maintainers keep their own copy of that version's source.

A test checks that the notices link the dugite-native release that `dugite` downloads. The Git, Git for Windows and Git LFS versions are not checked.

# Build the Mac app separately for Intel and Apple Silicon

Status: Accepted

## Context

The Mac app shipped as one universal build. The included git from [ship-git-with-the-app.md](ship-git-with-the-app.md) is downloaded by `dugite` for one architecture, so a universal build would hold the same git in both halves, which electron-builder refuses to merge. GitHub Desktop, which also ships `dugite`, builds one Mac app per architecture.

## Decision

Release a separate Mac app for Intel (`x64`) and Apple Silicon (`arm64`). A `beforePack` hook in `scripts/download-git-for-arch.mts` downloads `dugite`'s git for each architecture before it is packed.

## Consequences

The releases page has two Mac downloads, and people pick the one for their Mac. Each push to `main`, pull request and release checks that each Mac app holds git for its architecture, but no Intel Mac runs the built Intel app before release.

After a local Mac build, `node_modules/dugite/git` holds git for the architecture packed last. Run `npm ci` to restore git for the machine's own architecture.

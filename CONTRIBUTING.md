# Contributing

## Development

You need Node.js 24 (see `.nvmrc`) and git.

```bash
npm install
npm run dev
```

[ARCHITECTURE.md](ARCHITECTURE.md) describes how the app is put together, [docs/decisions](docs/decisions/) records why it's built this way, and [AGENTS.md](AGENTS.md) contains guidance for agents.

## Checks

Run these before pushing. CI runs the same checks on Windows, Linux, and Apple Silicon and Intel Macs, and each push to `main` and each pull request also builds the Windows, macOS and Linux installers. CI also runs the `src/main` tests on Linux with each minor version of git from 2.38 ([why](docs/decisions/test-every-git-version.md)).

```bash
npx prettier --check .
npm run lint
npm run typecheck
npm test
```

## Releasing

Releases are automated with [release-please](https://github.com/googleapis/release-please-action) and depend on [Conventional Commits](https://www.conventionalcommits.org/).

1. Each `feat` or `fix` commit on `main` updates an open Release PR with the next version and changelog.
2. Merging the Release PR tags the release and starts the Windows, macOS and Linux builds.
3. The release is published once all three builds succeed. If a build fails, the release stays a draft until you use **Re-run failed jobs**. **Re-run all jobs** finds nothing new to release, so it skips the builds and publishing, and the run shows green with the draft still unpublished.

When `dugite` is updated, add a plain name for each new setting to [src/renderer/src/git-settings/setting-names.ts](src/renderer/src/git-settings/setting-names.ts). A test fails and lists the settings that have none. Generate `resources/git-config-docs.json` and `resources/git-command-docs.json` again with `node scripts/git-config-docs.mts <git version>` and `node scripts/git-command-docs.mts <git version>`. Also change the versions and links in [src/main/git-source-offer.txt](src/main/git-source-offer.txt) to the new dugite-native release, and keep a copy of the sources that release builds from (the dugite-native tag, Git, Git for Windows and Git LFS) somewhere the maintainers can still reach in three years. The Git entry in the app's open source notices offers that source for three years after a version was last offered for download.

CI doesn't run on the Release PR, because pull requests opened by `GITHUB_TOKEN` don't trigger it automatically.

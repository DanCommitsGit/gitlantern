# Ship git with the app

Status: Accepted. The universal Mac build described in Consequences is superseded by [mac-build-per-architecture.md](mac-build-per-architecture.md).

## Context

GitLantern ran only the git installed on the computer, so someone without git couldn't open a repository until they installed one. Some people still need their installed git, for example to find programs such as `gpg` for commit signing, which the included git may not find.

## Decision

The app ships git through `dugite`, which downloads a relocatable git build for Windows, macOS and Linux, and uses it by default. The Git settings section can switch to the installed git, found at the saved location or on `PATH`.

The included git reads the same user settings as the installed git. When an installed git reports its system settings file through `git var GIT_CONFIG_SYSTEM`, the included git reads that file instead of its own, so system settings such as line endings and the credential helper match too.

Only dugite's `setupEnvironment` is used, and every command still goes through `runGit` with the rules from [run-real-git-binary.md](run-real-git-binary.md): an absolute git path, the repository passed with `-C`, no shell, and `--end-of-options` before revision arguments. A new branch name is the value of `switch -c`, so `--end-of-options` can't go before it. Branch names starting with `-` are rejected by the main process's IPC validation and by git.

## Consequences

The installers include a full git build, so they are larger. Updating the included git means updating `dugite`.

The included git has to be unpacked from `app.asar` to run, which `electron-builder.yml` does. `dugite` downloads git for the architecture of the machine that runs `npm install`, so the universal Mac app holds git for one architecture.

An installed git older than 2.42 can't report its system settings file, so with one of those the included git reads its own system settings.

# Answer git's questions in the app

Status: Accepted

## Context

git and ssh ask for a username, a password, an SSH key's passphrase, or whether to trust a server they haven't connected to before. GitLantern starts git with no terminal to type into.

## Decision

GitLantern gives git and ssh a script as their askpass program (`GIT_ASKPASS` and `SSH_ASKPASS`). The script hands each question to GitLantern over a connection that stays on this computer, and GitLantern shows its own form. On Linux, a program the desktop session already set in `SSH_ASKPASS` or `GIT_ASKPASS` stays in use, so that sign-ins it handles, such as passphrases kept in KWallet, keep working. A program named by git's `core.askPass` setting stays in use on every system.

A real terminal inside the app was rejected, because the `node-pty` package stops programs on Windows with `child_process.fork`, which the packaged app can't use, and ships no Linux builds. Leaving questions to fail was rejected, because Fetch, Pull and Push then can't be used without a credential helper.

## Consequences

Any program the user's git starts can show a question. On Linux and macOS the script needs bash. Answers are kept only in memory until the action ends. Windows' own OpenSSH, when `core.sshCommand` or `GIT_SSH` names it, can't run the script, so its questions still fail.

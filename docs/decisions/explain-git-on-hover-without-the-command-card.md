# Explain git on hover without the command card

Status: Accepted

## Context

[real-git-terms.md](real-git-terms.md) labelled actions with git's own words and relied on showing the real command behind each action to teach git. GitLantern now aims to do everything people use the git command line for while staying easy to use for people new to git, and teaching git comes second. The command card and command bar, which show each command, are off by default, so someone who leaves the settings alone sees no commands.

## Decision

Labels keep git's own words, such as Commit, Stash and Rebase, so the app and git's documentation use one vocabulary. Hovering over a button or a git term explains it in plain words. The git command shows only when the command card or command bar is turned on in Settings. There is no terminology setting.

## Consequences

Each command's plain explanation, now shown only in the command card, must also show with the card off. Every action and git term a newcomer meets needs a hover explanation.

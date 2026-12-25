# Run commands the user types during a rebase

Status: Superseded by [run-typed-git-commands.md](run-typed-git-commands.md)

## Context

`git rebase -x "npm test"` runs a command after commits, so a test or a formatter can check each one. GitLantern aims to do everything people use the git command line for. Its renderer otherwise asks the main process for named actions and never sends git arguments, and a command someone types is free text that a shell runs.

## Decision

The renderer sends the command's text, and the main process writes it into git's rebase list as an `exec` line, which git runs with its shell. It is the one exception to the renderer sending no git arguments. No setting turns it off.

## Consequences

The main process can't check what a command does, so code running in the renderer could run any program this way. A command is limited to one line.

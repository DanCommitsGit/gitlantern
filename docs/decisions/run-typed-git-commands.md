# Run typed git commands

Status: Accepted

## Context

GitLantern aims to replace the git command line without losing what beginners need. Buttons cover only the commands that have one. The renderer asks the main process for named actions and never sends git arguments, and a command someone types is free text that a shell can run.

## Decision

People can type any git command in Search commands, and the command runs as typed. A line with a pipe or `&&` goes through git's own shell. The app's forms answer the questions git asks ([answer-git-questions-in-the-app.md](answer-git-questions-in-the-app.md)).

The renderer sends the command's text, and the main process reads the text itself and runs the command. The commands run during a rebase are sent the same way: the main process writes each one into git's rebase list as an `exec` line, which git runs with its shell. Typed commands are the one exception to the renderer sending no git arguments. No setting turns typed commands off.

The descriptions of commands and options come from git's documentation in `resources/git-command-docs.json`, shipped the way the descriptions of git's settings are ([ship-git-config-descriptions.md](ship-git-config-descriptions.md)).

A full terminal panel was rejected for the reasons in [answer-git-questions-in-the-app.md](answer-git-questions-in-the-app.md). A fixed list of allowed commands was rejected, because any command left out still needs the command line. Running the app's button in place of the typed command was rejected, because the button doesn't always do what the words say.

## Consequences

Code running in the renderer could run any program by sending a command that starts one. Unless the setting for asking is off, the main process asks before a command that Undo can't take back or that starts a program other than git, but it can't know everything a program does. It asks about another repository that isn't trusted whatever the setting.

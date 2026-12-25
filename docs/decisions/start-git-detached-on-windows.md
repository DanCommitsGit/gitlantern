# Start git detached on Windows

Status: Accepted

## Context

A git that is running when the app quits should finish. On Windows, Node puts the programs it starts, but not the programs that those start, in a job that Windows ends together with the app. The `git.exe` that the app starts is usually Git for Windows' launcher, which starts the real git. When the app quit while the launcher was still starting the real git, the real git was left suspended: it never ran and never ended.

## Decision

On Windows, `runGit` and `GitStream` start git with Node's `detached` option, which keeps git out of that job.

Waiting at quit for running git commands was rejected, because only the moment of starting git is at risk and the app would have to stay open for whole commands. Starting the real git instead of the launcher was rejected, because quitting would then end git partway through a command. Ending stuck git processes when the app next starts would remove them without preventing them.

## Consequences

Quitting no longer ends a git that was started without the launcher.

Ending the app by force while it is starting git can still leave a suspended git. Retest ending the app by force once Electron ships the change to how libuv starts programs ([libuv/libuv pull request 5458](https://github.com/libuv/libuv/pull/5458)).

[stop-commands-with-a-windows-job-object.md](stop-commands-with-a-windows-job-object.md) says that Node puts the git it starts in a job that ends with the app, which is no longer so. Git still stays out of a command's job, so **Stop command** ends the command without ending git.

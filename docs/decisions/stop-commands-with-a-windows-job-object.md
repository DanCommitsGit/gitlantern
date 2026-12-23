# Stop commands with a Windows job object

Status: Accepted

## Context

**Stop command** ends a command that a rebase is running and everything the command started. `taskkill /T` finds those programs by the process id of the program that started them. Windows gives the id of a program that has ended to a new one, so `taskkill /T` could end a program that has nothing to do with the command, and it misses programs whose own starter has ended.

A job object is a group of processes that Windows keeps. A program that a member starts joins the group, and the whole group can be ended at once. Neither Node nor Electron has a function for job objects.

## Decision

On Windows, each command's shell is put in a job object of its own before the command starts, and **Stop command** ends that job. The Windows functions are called through `koffi`, a package that calls functions in a DLL. `@seydx/win-job` is made for job objects, but it was new, had few users, and can't open a job by name. GitLantern needs that to stop a command after a restart.

Git is not in the job. Node puts the git it starts in a job that Windows ends together with the app. A job made for git would be inside that one, so closing the app would end the command too.

## Consequences

The app ships `koffi` on every platform and uses it only on Windows. A wrong declaration of a Windows function can crash the app, so all of them are in `src/main/git/windows-jobs.ts`.

Each command starts about 0.1 seconds later, because its shell waits until GitLantern has put it in the job. When GitLantern ends while git is running the rebase, such as in a crash, the next command's shell goes on after about 3 seconds. Commands then have no job until the rebase stops and is continued in GitLantern, and **Stop command** ends only the programs that git's shell lists.

A program in the job gets an error from Windows when it asks to start another program outside the job. If the job allowed that, git's shell would start every program outside it.

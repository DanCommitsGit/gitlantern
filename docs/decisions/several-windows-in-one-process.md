# Several windows in one process

Status: Accepted

## Context

People work on several repositories at the same time and want each open in its own window. A planned "Open in GitLantern" entry in the Windows Explorer folder menu also needs to open a folder in a new window, or bring forward the window that already shows that repository.

Running one app process per window would give each process its own updater and settings store, and every process would write `state.json`. The NSIS update installer also closes every other running copy of the app.

## Decision

Run one process that can have many windows, each with its own `RepositorySession`. The main process finds the session from the window that sent each message.

- Each window has its own open repository, trust prompt, folder watcher, clone, dialog tint and crash timer. Settings, the updater, the theme, the recent repositories, trusted programs and the git in use are shared.
- Opening a repository that another window already shows brings that window forward instead. Two folders are the same repository when `git rev-parse --show-toplevel` gives the same path for both.
- With "Open the last repository" as the startup setting, the app reopens a window for each repository that was open when it quit. Windows on the welcome screen aren't reopened, and the last window to close counts as open at quit.
- The app holds a single-instance lock, so launching it again while it runs opens a new window on the welcome screen.
- File > New window, or Ctrl+Shift+N, opens a window on the welcome screen.
- Closing a window while a clone runs in it asks first. Quitting asks the same in each window with a running clone.
- A window that crashes again within a minute asks whether to reload it or close it, and closing it leaves the other windows open.

## Consequences

`state.json` stores a list of open repositories instead of one, moved over by a format change. Every IPC handler has to use the sending window's session. A second copy of the app can't run on the same data folder.

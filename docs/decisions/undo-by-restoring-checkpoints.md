# Undo by restoring checkpoints

Status: Accepted

## Context

Undo and Redo cover about 30 actions, including commit, switch, merge, reset, discarding changes, and the stash and branch actions.

Giving each action a hand-written opposite command, such as `git reset --soft HEAD~1` for a commit, needs a separate reverse for every action, each with its own special cases. Hard reset and discarding changes delete uncommitted work, which no command brings back.

The reflog records where `HEAD` and each branch pointed, but nothing about the index, the files on disk or untracked files. Deleting a branch deletes its reflog, tags have no reflog unless `core.logAllRefUpdates` is `always`, and the reflog can be turned off. Using the reflog for branches alongside checkpoints for everything else would save no time either, because reading the branches is already a single `git for-each-ref` and the reflog would still have to be read.

## Decision

Before and after each recorded action, the app reads a checkpoint of the parts of the repository the action can change: `HEAD`, branches with their upstreams, tags, the stash list, the index as a tree, and the files on disk as a tree written through a copy of the index. Undo puts back what the action changed as it was in the before checkpoint, and Redo puts back the after checkpoint, using ordinary git commands such as `git restore`, `git update-ref` and `git stash store`.

Undo and Redo refuse to run when the repository no longer matches what the action left:

- When something the action changed was changed again afterward, they refuse and empty the Undo and Redo lists.
- When an untracked file is in the way, or when commits that reached the upstream after the action would be lost, they also refuse and empty both lists.
- While the index has a conflict, they refuse and keep both lists.

Fetch and Push aren't recorded, and undoing Pull leaves the remote branches it downloaded.

## Consequences

Every recorded action, including discarding changes and a hard reset, is undone by the same code, and adding an action only takes choosing which parts of the repository it can change.

Each recorded action reads a checkpoint before it runs, so it takes longer to finish. The checkpoint after it is read once the action's result is back, and Undo and Redo wait for that.

The history is kept in memory, one per open repository, so it is empty after a restart.

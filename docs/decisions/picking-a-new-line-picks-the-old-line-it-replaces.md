# Picking a new line picks the old line it replaces

Status: Accepted

## Context

Git shows an edited line as a removed line and an added one, so staging only the added line keeps both versions. VS Code's Stage Selected Ranges takes the old line along with the new one. In a change with a different number of old and new lines, VS Code takes every old line of the change, even for a brand-new line.

## Decision

Picking a new line also picks the old line it replaces. In a change with as many new lines as old ones, that is the old line in the same position, as in VS Code. In any other change it is the one Split shows beside the new line, when the two share a word, and otherwise there is none. Ctrl-click (Cmd-click on macOS) picks or unpicks a new line with its old line, or an old line alone. Stage, Unstage, Restore and Stash act on the picked lines.

## Consequences

To stage only the new line, pick it, then Ctrl-click the old one. Restore acts on the picked lines only, unlike VS Code's Revert Selected Ranges, which restores the whole change.

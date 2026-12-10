# Keyboard focus outline starts with Tab

Status: Accepted

## Context

Chromium shows the `:focus-visible` outline on the focused element after almost any key press. Clicking a button and then pressing Shift outlines the button, although nothing was moved with the keyboard.

## Decision

The outline and the other keyboard focus styles turn on when Tab is pressed, or when Alt, F10 or Escape moves focus to or from the menu bar. A mouse click turns them off. Text boxes keep Chromium's behavior.

## Consequences

Moving with the arrow keys after a mouse click shows no outline until Tab is pressed.

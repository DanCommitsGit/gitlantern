# Popups for background pushes on macOS

Status: Accepted

## Context

When a push ends after its window was closed, GitLantern can say how it went with a system notification or with a popup window of its own, and the user chooses which. On macOS, Electron shows notifications through `UNNotification`, which needs a code-signed app. The macOS build has no Developer ID signature, and reports disagree on whether notifications from such a build appear. A notification that doesn't appear would leave a failed push unreported.

## Decision

On macOS, a push that ends after its window was closed always shows a popup, and Settings doesn't offer the choice there.

## Consequences

macOS users can't pick a notification, or turn off the popup for a push that worked. This can be revisited once the macOS build is signed with a Developer ID, or notifications from the current build are confirmed to appear on a Mac.

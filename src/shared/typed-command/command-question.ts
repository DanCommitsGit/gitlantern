/** A question to ask before a typed command runs. */
export interface CommandQuestion {
    title: string
    // What can't be undone.
    detail: string
    // Why the check failed, from git.
    reason?: string
    confirmLabel: string
}

import type { Stash } from './repository-types'

// Reads "On main: Fix login" (a stash made with a message) and "WIP on main: 1a2b3c4 Add search" (one without).
const STASH_SUBJECT = /^(WIP on|On) ([^:]+): (.*)$/

export function parseStashSubject(subject: string): Pick<Stash, 'message' | 'branchName'> {
    const parts = STASH_SUBJECT.exec(subject)
    if (parts === null) return { message: subject, branchName: null }
    const [, prefix, branchName, rest] = parts
    return {
        message: prefix === 'WIP on' ? `WIP ${rest}` : rest,
        branchName: branchName === '(no branch)' ? null : branchName
    }
}

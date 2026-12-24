import type { CommitFixup } from '../../shared/commit-options'

// The commit a fixup or squash commit is for, with its summary for the form to show.
export interface FixupTarget extends CommitFixup {
    subject: string
}

// Asks the commit form to focus the summary, to tick Amend, to replace its message, or to make a fixup or squash commit. Each request is a
// new object, so repeating one acts again. With askFirstAs, the form leaves Amend alone and asks before replacing its
// text. The dialog says "Your summary and description will be replaced by {askFirstAs}", for example "the message of
// a1b2c3d".
export type CommitFormRequest =
    | { kind: 'focus' }
    | { kind: 'amend' }
    | { kind: 'message'; summary: string; description: string; askFirstAs?: string }
    | { kind: 'fixup'; target: FixupTarget }

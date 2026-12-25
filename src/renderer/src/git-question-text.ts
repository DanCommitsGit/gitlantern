import { serverNameOf, type EditPurpose, type GitQuestion } from '../../shared/git-questions'

export interface GitQuestionText {
    title: string
    // The submit button's label, or null when there is nothing to submit.
    submitLabel: string | null
    // The label of the password, passphrase or answer field, or null when there is no such field.
    secretLabel: string | null
}

const EDIT_TITLES: Record<Exclude<EditPurpose, 'other'>, string> = {
    'commit-message': 'Write the commit message',
    'merge-message': 'Write the merge message',
    'tag-message': 'Write the tag message',
    note: 'Write the note',
    'rebase-list': 'Edit the rebase list',
    hunk: 'Edit the hunk',
    'branch-description': 'Describe the branch'
}

export function gitQuestionText(question: GitQuestion): GitQuestionText {
    switch (question.kind) {
        case 'edit-file':
            return {
                title:
                    question.purpose === 'other'
                        ? `Edit ${question.fileName}`
                        : EDIT_TITLES[question.purpose],
                submitLabel: 'Save',
                secretLabel: null
            }
        case 'sign-in':
            return {
                title: `Sign in to ${serverNameOf(question.address)}`,
                submitLabel: 'Sign in',
                secretLabel: 'Password or access token'
            }
        case 'server-password':
            return { title: `Sign in to ${question.host}`, submitLabel: 'Sign in', secretLabel: 'Password' }
        case 'passphrase':
            return { title: 'Unlock your SSH key', submitLabel: 'Unlock', secretLabel: 'Passphrase' }
        case 'new-server':
            return { title: `Connect to ${question.host}?`, submitLabel: 'Connect', secretLabel: null }
        case 'touch-key':
            return { title: 'Touch your security key', submitLabel: null, secretLabel: null }
        case 'other':
            return { title: 'Git needs an answer', submitLabel: 'Continue', secretLabel: 'Answer' }
    }
}

/** The line above the fields when the last answer was wrong, or null. */
export function retryTextOf(question: GitQuestion): string | null {
    if (!question.isRetry) return null
    if (question.kind === 'passphrase') return "That passphrase didn't work. Try again."
    return question.kind === 'server-password' ? "That password didn't work. Try again." : null
}

/** Whether the question signs in to github.com, which takes a token instead of a password. */
export function isGitHubSignIn(question: GitQuestion): boolean {
    return question.kind === 'sign-in' && serverNameOf(question.address) === 'github.com'
}

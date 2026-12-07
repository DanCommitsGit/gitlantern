import type { Commit } from '../../shared/history-types'
import type { RowMenuItem } from './components/RowMenu'

export interface CommitMenuActions {
    createTag(commitHash: string): void
    copyText(text: string): void
}

function commitMessageOf(commit: Commit): string {
    return commit.body === '' ? commit.subject : `${commit.subject}\n\n${commit.body}`
}

export function commitMenuItems(commit: Commit, actions: CommitMenuActions): RowMenuItem[] {
    return [
        { label: 'Create tag…', preview: null, onSelect: () => actions.createTag(commit.hash) },
        {
            label: 'Copy hash',
            preview: null,
            startsGroup: true,
            onSelect: () => actions.copyText(commit.hash)
        },
        { label: 'Copy message', preview: null, onSelect: () => actions.copyText(commitMessageOf(commit)) }
    ]
}

import type { SearchAction } from './search-action'

const HEADING = 'Repository'

export function addRemoteAction(
    isRunning: boolean,
    lockReason: string | null,
    addRemote: () => void
): SearchAction {
    return {
        id: 'add-remote',
        label: 'Add remote…',
        heading: HEADING,
        preview: null,
        explanation: 'Connects this repository to a copy somewhere else',
        searchWords: ['git remote add', 'new remote'],
        disabled: isRunning || lockReason !== null,
        note: lockReason ?? undefined,
        onSelect: addRemote
    }
}

export function cloneAction(clone: (url?: string) => void): SearchAction {
    return {
        id: 'clone',
        label: 'Clone…',
        heading: HEADING,
        preview: {
            typedCommand: 'git clone',
            explanation: 'Downloads a repository from a URL into a new folder'
        },
        searchWords: ['git clone', 'download repository'],
        onSelect: () => clone(),
        onSelectWithText: clone
    }
}

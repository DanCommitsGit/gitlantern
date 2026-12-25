import type { RepositoryStatus } from '../../../shared/repository-types'
import type { CommandView } from '../../../shared/typed-command/command-view'
import type { FileSelection } from '../selected-change'

type ChangesCommandView = Extract<CommandView, { kind: 'changes' }>

/** The file Changes selects for a view, or null to keep the selection. */
export function selectionOfView(
    { list, path }: ChangesCommandView,
    status: RepositoryStatus
): FileSelection | null {
    const staged = list === 'staged'
    if (path !== null) return { path, staged }
    const first = staged ? status.staged[0] : status.unstaged[0]
    if (first !== undefined) return { path: first.path, staged }
    const firstStaged = list === null ? status.staged[0] : undefined
    return firstStaged === undefined ? null : { path: firstStaged.path, staged: true }
}

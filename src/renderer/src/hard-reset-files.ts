import type { RepositoryStatus } from '../../shared/repository-types'

// The files with changes `git reset --hard` throws away. Untracked files stay.
export function filesLostByHardReset(status: Pick<RepositoryStatus, 'staged' | 'unstaged'>): string[] {
    const paths = [...status.staged, ...status.unstaged]
        .filter((change) => change.status !== '?')
        .map((change) => change.path)
    return [...new Set(paths)]
}

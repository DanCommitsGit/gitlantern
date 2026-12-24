import type { DiffLine } from './repository-types'

/** The removed and added lines between two context lines, as indexes into `kinds`. */
export interface ChangeRun {
    removed: number[]
    added: number[]
}

// A 'no-newline' note doesn't end a run.
export function changeRuns(kinds: readonly DiffLine['kind'][]): ChangeRun[] {
    const runs: ChangeRun[] = []
    let open: ChangeRun | null = null
    kinds.forEach((kind, index) => {
        if (kind === 'context') open = null
        if (kind !== 'removed' && kind !== 'added') return
        if (open === null) {
            open = { removed: [], added: [] }
            runs.push(open)
        }
        open[kind].push(index)
    })
    return runs
}

import type { ReflogSource } from '../../shared/reflog-types'
import { fuzzyFilter } from '../../shared/text-search'
import type { RefPickerGroup } from './components/RefPicker'

export interface ReflogSourceItem {
    source: ReflogSource
    // The text shown and searched.
    label: string
}

export function reflogSourceLabel(source: ReflogSource): string {
    return source.kind === 'head' ? 'HEAD' : source.name
}

// A local branch can be named like a remote branch, so the key holds the kind too.
export function reflogSourceKey({ source }: ReflogSourceItem): string {
    return source.kind === 'head' ? 'head' : `${source.kind}:${source.name}`
}

/** HEAD, then local and remote branches. With text typed, the matching branches are listed together. */
export function reflogSourceGroups(
    query: string,
    branchNames: readonly string[],
    remoteBranchNames: readonly string[]
): RefPickerGroup<ReflogSourceItem>[] {
    const typedText = query.trim()
    const itemOf = (source: ReflogSource): ReflogSourceItem => ({ source, label: reflogSourceLabel(source) })
    const matching = (items: ReflogSourceItem[]): ReflogSourceItem[] =>
        fuzzyFilter(items, typedText, ['label'])

    const head = matching([itemOf({ kind: 'head' })])
    const local = branchNames.map((name) => itemOf({ kind: 'branch', name }))
    const remote = remoteBranchNames.map((name) => itemOf({ kind: 'remote', name }))
    const branchGroups =
        typedText === ''
            ? [
                  { value: 'Branches', items: local },
                  { value: 'Remote branches', items: remote }
              ]
            : [{ value: 'Matching', items: matching([...local, ...remote]) }]

    return [{ value: '', items: head }, ...branchGroups].filter((group) => group.items.length > 0)
}

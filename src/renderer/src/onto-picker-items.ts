import type { NamedCommit } from '../../shared/gitlantern-api'
import { placeName, type RebasePlace } from '../../shared/rebase-list'
import type { Branch, RemoteBranch, Tag } from '../../shared/repository-types'
import { fuzzyFilter } from '../../shared/text-search'
import type { RefPickerGroup } from './components/RefPicker'
import { stayText } from './rebase-list-text'

export interface OntoItem {
    // null for staying where the list is.
    place: RebasePlace | null
    label: string
    summary: string | null
    // Unix seconds, for a branch or tag.
    committedAt: number | null
    isPicked: boolean
}

export interface OntoChoices {
    stay: { baseHash: string | null; summary: string | null }
    branches: Branch[]
    remoteBranches: RemoteBranch[]
    tags: Tag[]
    currentBranchName: string | null
    // The commit the typed text names, when it is a hash.
    typedCommit: NamedCommit | null
    // The picked commit, when a commit was picked by hash.
    pickedCommit: NamedCommit | null
    picked: RebasePlace | null
}

/** Whether `text` can be the start of a commit hash in a repository whose hashes are `hashLength` characters. */
export function isTypedHash(text: string, hashLength: number): boolean {
    return /^[0-9a-f]{4,}$/i.test(text) && text.length <= hashLength
}

export function placeKey({ place }: OntoItem): string {
    return place === null ? 'stay' : `${place.kind}:${place.name}`
}

function newestFirst(first: OntoItem, second: OntoItem): number {
    return second.committedAt! - first.committedAt!
}

export function ontoGroups(query: string, choices: OntoChoices): RefPickerGroup<OntoItem>[] {
    const { stay, branches, remoteBranches, tags, currentBranchName, typedCommit, pickedCommit, picked } =
        choices
    const typedText = query.trim()
    const itemOf = (kind: RebasePlace['kind'], name: string, committedAt: number): OntoItem => ({
        place: { kind, name },
        label: name,
        summary: null,
        committedAt,
        isPicked: picked?.kind === kind && picked.name === name
    })

    const stayItem: OntoItem = {
        place: null,
        label: stayText(stay.baseHash),
        summary: stay.summary,
        committedAt: null,
        isPicked: picked === null
    }
    // The summary isn't searched: typed text that loosely matched it would put this item above the branch meant.
    const ungrouped = fuzzyFilter([stayItem], typedText, ['label'])
    const commitItem = ({ commitHash, summary }: NamedCommit): OntoItem => {
        const place: RebasePlace = { kind: 'commit', name: commitHash }
        return {
            place,
            label: placeName(place),
            summary,
            committedAt: null,
            isPicked: picked?.kind === 'commit' && picked.name === commitHash
        }
    }
    // The picked commit is found by its hash, as the others are by their names.
    const found = fuzzyFilter(pickedCommit === null ? [] : [commitItem(pickedCommit)], typedText, ['label'])
    ungrouped.push(...found)
    if (typedCommit !== null && !found.some((item) => item.place!.name === typedCommit.commitHash)) {
        ungrouped.push(commitItem(typedCommit))
    }

    const local = branches
        .filter((branch) => branch.name !== currentBranchName)
        .map((branch) => itemOf('branch', branch.name, branch.committedAt))
        .toSorted(newestFirst)
    const remote = remoteBranches
        .map((branch) => itemOf('remoteBranch', branch.name, branch.committedAt))
        .toSorted(newestFirst)
    const branchItems = fuzzyFilter([...local, ...remote], typedText, ['label'])
    const tagItems = fuzzyFilter(
        tags.map((tag) => itemOf('tag', tag.name, tag.createdAt)).toSorted(newestFirst),
        typedText,
        ['label']
    )

    return [
        { value: '', items: ungrouped },
        { value: typedText === '' ? 'Branches' : 'Matching', items: branchItems },
        { value: 'Tags', items: tagItems }
    ].filter((group) => group.items.length > 0)
}

import { useEffect, useEffectEvent, useState } from 'react'
import type { RebaseList, RebaseListFrom, RebasePlace } from '../../shared/rebase-list'
import { errorMessage } from './error-message'
import type { RebaseListState } from './rebase-list-state'

interface RebaseOntoOptions {
    // null until the list has been read.
    state: RebaseListState | null
    // The repository's read count, which goes up when branches can have moved.
    refreshCount: number
    isBusy: boolean
    // Replaces the list with another reading of the same branch. A later call makes an earlier answer count for nothing.
    relist(read: () => Promise<RebaseList>): void
    // Makes the answer still on its way count for nothing.
    cancelRead(): void
    // A number that changes with each call of `relist` or `cancelRead`.
    readNumber(): number
    onFailure(failure: string): void
}

export interface RebaseOntoActions {
    // Whether git's setting keeps merges.
    gitKeepsMerges: boolean
    // What the box was set to, or null while untouched.
    chosenKeepsMerges: boolean | null
    // null rebases onto nothing else.
    pickPlace(place: RebasePlace | null): void
    setKeepsMerges(keepsMerges: boolean): void
    leaveOlderOut(): void
    addOlderBack(): void
}

/** Rebasing the list onto a branch, tag or commit. */
export function useRebaseOnto({
    state,
    refreshCount,
    isBusy,
    relist,
    cancelRead,
    readNumber,
    onFailure
}: RebaseOntoOptions): RebaseOntoActions {
    // What the person set the box to; null while untouched.
    const [chosenKeepsMerges, setChosenKeepsMerges] = useState<boolean | null>(null)
    const [gitKeepsMerges, setGitKeepsMerges] = useState<boolean | null>(null)

    // `oldestHash` leaves off the commits older than it. When the list can't start there any more, all are listed.
    async function readOnto(
        place: RebasePlace,
        keepsMerges: boolean | null,
        oldestHash: string | null
    ): Promise<RebaseList> {
        const from = { onto: { kind: place.kind, name: place.name }, keepsMerges }
        const list = await (oldestHash === null
            ? window.api.readRebaseList(from)
            : window.api.readRebaseList({ ...from, oldestHash }).catch(() => window.api.readRebaseList(from)))
        if (keepsMerges === null) setGitKeepsMerges(list.keepsMerges)
        return list
    }

    function readStaying(oldestHash: string): Promise<RebaseList> {
        const from: RebaseListFrom = { oldestHash }
        return window.api.readRebaseList(from).catch(() => window.api.readRebaseList({ unpushed: true }))
    }

    function pickPlace(place: RebasePlace | null): void {
        if (state === null) return
        if (place !== null) relist(() => readOnto(place, chosenKeepsMerges, null))
        else if (state.list.onto === null) cancelRead()
        else relist(() => readStaying(state.stay.oldestHash))
    }

    function relistOnto(keepsMerges: boolean | null, oldestHash: string | null): void {
        const onto = state?.list.onto
        if (onto) relist(() => readOnto(onto, keepsMerges, oldestHash))
    }

    // Reads the list again when the picked branch or tag moved, and clears the pick when it is gone.
    const checkPlace = useEffectEvent(() => {
        const onto = state?.list.onto
        if (!onto || onto.kind === 'commit' || isBusy) return
        const asked = readNumber()
        window.api.readNamedCommit({ kind: onto.kind, name: onto.name }).then(
            (named) => {
                if (asked !== readNumber()) return
                if (named === null) pickPlace(null)
                else if (named.commitHash !== onto.commitHash) {
                    relistOnto(chosenKeepsMerges, onto.oldestHash)
                }
            },
            (error: unknown) => onFailure(errorMessage(error))
        )
    })
    useEffect(() => checkPlace(), [refreshCount])

    return {
        gitKeepsMerges: gitKeepsMerges ?? state?.list.keepsMerges ?? false,
        chosenKeepsMerges,
        pickPlace,
        setKeepsMerges: (keepsMerges) => {
            setChosenKeepsMerges(keepsMerges)
            relistOnto(keepsMerges, state?.list.onto?.oldestHash ?? null)
        },
        leaveOlderOut: () => relistOnto(chosenKeepsMerges, state?.stay.oldestHash ?? null),
        addOlderBack: () => relistOnto(chosenKeepsMerges, null)
    }
}

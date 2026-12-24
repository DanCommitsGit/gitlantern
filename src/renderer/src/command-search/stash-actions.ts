import type { Stash } from '../../../shared/repository-types'
import type { PopupMenuItem } from '../popup-menu-item'
import { lockReasonOf } from '../repository-lock'
import { dropAllStashesItem, stashItems, type StashItems } from '../stash-menu-items'
import { menuItemChoice } from './menu-item-choice'
import type { ChoiceAction, SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Stashes'

export interface StashActionsState {
    // Newest first.
    stashes: Stash[]
    // Whether the setting asks Pop and Apply to stage again what was staged.
    restagesStaged: boolean
    isRunning: boolean
    lockReason: string | null
    show(stash: Stash): void
    apply(stash: Stash): void
    pop(stash: Stash): void
    createBranch(stash: Stash): void
    drop(stash: Stash): void
    dropAll(): void
}

export function stashSearchActions(state: StashActionsState): SearchAction[] {
    const { stashes, restagesStaged, isRunning, lockReason } = state
    const itemsOf = (stash: Stash): StashItems =>
        stashItems(stash, {
            restages: restagesStaged || stash.gitRestages,
            isRunning,
            onApply: () => state.apply(stash),
            onPop: () => state.pop(stash),
            onCreateBranch: () => state.createBranch(stash),
            onDrop: () => state.drop(stash)
        })

    function step(
        id: string,
        label: string,
        placeholder: string,
        explanation: string,
        command: string,
        directLabel: (message: string) => string,
        itemOf: (stash: Stash) => PopupMenuItem,
        { isDefaultForName = false, isNewestMeant = false } = {}
    ): SearchAction[] {
        const choices: ChoiceAction[] = stashes.map((stash, position) =>
            menuItemChoice(
                itemOf(stash),
                {
                    id: `${id}:${stash.hash}`,
                    label: stash.message,
                    directLabel: directLabel(stash.message),
                    names: [stash.message],
                    heading: HEADING,
                    explanation,
                    // git takes the newest stash when a command names none.
                    commandsWithoutName: isNewestMeant && position === 0 ? [command] : undefined
                },
                lockReason
            )
        )
        return stepActions(
            {
                id,
                label,
                heading: HEADING,
                explanation,
                choicePlaceholder: placeholder,
                searchWords: [`git ${command}`],
                isDefaultForName,
                disabled: choices.every((choice) => choice.disabled),
                note: lockReason ?? undefined
            },
            choices
        )
    }

    const dropAll = dropAllStashesItem(isRunning, state.dropAll)
    const dropAllNote = lockReasonOf(lockReason, dropAll.preview?.typedCommand ?? null)
    return [
        ...step(
            'show-stash',
            'Show a stash…',
            'Stash to show',
            'Shows the files and changes in a stash',
            'stash show',
            (message) => `Show ${message}`,
            (stash) => ({ label: 'Show', preview: null, onSelect: () => state.show(stash) }),
            { isDefaultForName: true }
        ),
        ...step(
            'apply-stash',
            'Apply a stash…',
            'Stash to apply',
            "Puts a stash's changes back and keeps the stash",
            'stash apply',
            (message) => `Apply ${message}`,
            (stash) => itemsOf(stash).apply,
            { isNewestMeant: true }
        ),
        ...step(
            'pop-stash',
            'Pop a stash…',
            'Stash to pop',
            "Puts a stash's changes back and removes the stash",
            'stash pop',
            (message) => `Pop ${message}`,
            (stash) => itemsOf(stash).pop,
            { isNewestMeant: true }
        ),
        ...step(
            'branch-from-stash',
            'Create branch from a stash…',
            'Stash to make a branch from',
            "Makes a branch and puts a stash's changes on the branch",
            'stash branch',
            (message) => `Create branch from ${message}…`,
            (stash) => itemsOf(stash).createBranch
        ),
        ...step(
            'drop-stash',
            'Drop a stash…',
            'Stash to drop',
            'Deletes a stash and the changes in the stash, after asking',
            'stash drop',
            (message) => `Drop ${message}…`,
            (stash) => itemsOf(stash).drop,
            { isNewestMeant: true }
        ),
        ...(stashes.length === 0
            ? []
            : [
                  {
                      id: 'drop-all-stashes',
                      label: dropAll.label,
                      heading: HEADING,
                      preview: dropAll.preview,
                      searchWords: ['git stash clear'],
                      disabled: dropAll.disabled || dropAllNote !== null,
                      note: dropAllNote ?? undefined,
                      onSelect: dropAll.onSelect
                  }
              ])
    ]
}

import type { SearchAction } from './search-action'

/** The row, choice or typed-text row with the id, or undefined when there is none any more. */
export function findAction(actions: readonly SearchAction[], id: string): SearchAction | undefined {
    for (const action of actions) {
        if (action.id === id && !action.unlisted) return action
        const choice = action.choices?.find((candidate) => candidate.id === id)
        if (choice) return choice
        if (action.typedText && id.startsWith(`${action.id}:`)) {
            return action.typedText.rowFor(id.slice(action.id.length + 1)) ?? undefined
        }
    }
    return undefined
}

import type { SearchAction } from './search-action'

/** Whether the command the row runs has the typed option. An option still being typed matches by its start. */
export function runsOption(action: SearchAction, option: string, isStillTyped: boolean): boolean {
    return (action.searchWords ?? []).some((phrase) =>
        phrase.split(' ').some((word) => (isStillTyped ? word.startsWith(option) : word === option))
    )
}

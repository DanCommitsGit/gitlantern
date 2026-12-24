import type { ChoiceAction, SearchAction } from './search-action'

export type StepDetails = Omit<SearchAction, 'preview' | 'choices'> & {
    choicePlaceholder: string
    explanation: string
}

/** A row that lists its choices, or no row when there are none. */
export function stepActions(details: StepDetails, choices: readonly ChoiceAction[]): SearchAction[] {
    return choices.length === 0 ? [] : [{ ...details, preview: null, choices }]
}

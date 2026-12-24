import type { CommandPreview } from '../command-preview'

/** A row of Search commands. */
export interface SearchAction {
    id: string
    label: string
    // The group the row is listed under.
    heading: string
    preview: CommandPreview | null
    // For a row without a preview.
    explanation?: string
    disabled?: boolean
    // Why the row is greyed out, shown in place of the explanation.
    note?: string
    accelerator?: string
    // Phrases that also find the row. A word starting with "-" is an option the row really runs.
    searchWords?: readonly string[]
    onSelect(): void
}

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
    // Left out on a row that only opens a list of its choices.
    onSelect?(): void
    // Finished rows for this one, listed when what is typed names one of them.
    choices?: readonly ChoiceAction[]
    // Makes choosing the row list its choices in the box. The text says what to pick.
    choicePlaceholder?: string
    // Lists the choices under the branch switcher's headings. Other lists of choices have none.
    choicesAreBranches?: boolean
    // Listed for a typed name alone, such as Switch for a branch's name.
    isDefaultForName?: boolean
    // A word of the label that names what every choice acts on, such as the current branch.
    contextName?: string | null
    // Found only through its choices or typed text, never listed itself.
    unlisted?: boolean
    typedText?: TypedText
    // The name a row made from typed text would create, for checking with git.
    newBranchName?: string
}

/** A finished choice of a row. Its label is what the list of choices shows. */
export interface ChoiceAction extends SearchAction {
    // The label outside the list of choices.
    directLabel: string
    // What typed words name the choice by.
    names: readonly string[]
    // Typed commands that mean this choice without naming it, such as "stash pop" for the newest stash.
    commandsWithoutName?: readonly string[]
}

/** A row built from text typed after one of `commands`. */
export interface TypedText {
    commands: readonly string[]
    rowFor(text: string): SearchAction | null
}

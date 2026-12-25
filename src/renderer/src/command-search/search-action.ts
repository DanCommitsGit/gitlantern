import type { CommandView } from '../../../shared/typed-command/command-view'
import type { CommandRecord } from '../../../shared/command-record'
import type { Commit } from '../../../shared/history-types'
import type { Suggestion } from '../../../shared/typed-command/suggestion-types'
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
    // Runs the row with text from a typed command, such as the URL to clone.
    onSelectWithText?(text: string): void
    // Choosing the row writes this into the box, which stays open.
    fillText?: string
    // Set on the rows listed for a typed git command that aren't buttons of the app.
    typedLine?:
        | { kind: 'run'; isChecking: boolean; hasEnterHint: boolean }
        | { kind: 'view'; view: CommandView }
        | { kind: 'suggestion'; suggestion: Suggestion }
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
    // Makes choosing the row list commits in the box.
    commitPicker?: CommitPicker
    // What the commit picker is already searched for when the row is chosen.
    commitSearch?: string
    // The commit a row of the commit picker acts on.
    commit?: Commit
}

export interface CommitPicker {
    // Words that, followed by part of a message or hash, start the picker searched for that part.
    commands: readonly string[]
    matchingLabel(search: string): string
    onRecord(record: CommandRecord): void
    // Called for the highlighted commit, so git can be asked whether the action can run on it.
    highlight(commit: Commit): void
    // The row for a commit, as things are now.
    rowFor(commit: Commit): SearchAction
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

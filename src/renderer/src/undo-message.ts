import { isGit } from '../../shared/typed-command/read-typed-command'
import type { TypedCommandOptions } from '../../shared/typed-command/split-words'
import type { UndoDirection } from '../../shared/undo'

/** What to say after Undo or Redo. A typed command keeps its own spelling. */
export function undoneMessage(label: string, direction: UndoDirection, options: TypedCommandOptions): string {
    const isCommand = isGit(label.split(' ')[0], options)
    const name = isCommand ? label : label.charAt(0).toUpperCase() + label.slice(1)
    return `${name} ${direction === 'undo' ? 'undone' : 'redone'}`
}

import type { CommandRecord } from './command-record'

/** An action that Undo takes back, or Redo does again. */
export interface UndoStep {
    // What the action did, worded to follow "Undo " or "Redo ", such as `commit “Fix login”`.
    label: string
    // The git commands Undo or Redo runs, as you'd type them.
    commands: string[]
}

export interface UndoState {
    undo: UndoStep | null
    redo: UndoStep | null
}

export const UNDO_DIRECTIONS = ['undo', 'redo'] as const

export type UndoDirection = (typeof UNDO_DIRECTIONS)[number]

export type UndoOutcome =
    | { kind: 'nothing-to-do' }
    | {
          kind: 'done'
          label: string
          records: CommandRecord[]
          // The message of the commit that Undo took back or Redo made again.
          commitMessage: { summary: string; description: string } | null
      }
    // Nothing ran. `reason` says why, such as "notes.txt was changed afterward". `historyCleared` is true when the
    // undo and redo lists were emptied, which every refusal does except one while git is stopped partway, since no
    // older action can be trusted to undo cleanly either.
    | { kind: 'refused'; label: string; reason: string; historyCleared: boolean }
    // A command failed partway. Its record is the last one.
    | { kind: 'failed'; label: string; records: CommandRecord[] }

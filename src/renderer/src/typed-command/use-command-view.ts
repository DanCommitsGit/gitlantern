import { useCallback, useEffect, useRef, useState } from 'react'
import { commandView, type CommandView } from '../../../shared/typed-command/command-view'
import { readTypedCommand } from '../../../shared/typed-command/read-typed-command'
import { useSettings } from '../settings/settings-context'

// How long Enter waits to know whether a view can show the line, before the line runs.
const ANSWER_WAIT_MILLISECONDS = 1000

export interface CommandViewAnswer {
    // The view that shows everything the line asks for, or null without one or before the answer.
    view: CommandView | null
    isPending: boolean
    // Calls `then` with the answer, or with null when there is none in time. Editing the line cancels the call.
    holdEnter(then: (view: CommandView | null) => void): void
    cancelHold(): void
}

/** Asks git whether a view can show what the typed line asks for. An empty `line` asks nothing. */
export function useCommandView(line: string): CommandViewAnswer {
    const { fileListStyle } = useSettings().settings
    const [answered, setAnswered] = useState<{ line: string; view: CommandView | null } | null>(null)
    const hold = useRef<() => void>(() => {})
    const typed = line === '' ? null : readTypedCommand(line, { platform: window.api.platform })
    const isAsked = typed?.kind === 'git' && commandView(typed) !== null

    const read = useCallback(
        (asked: string): Promise<CommandView | null> =>
            window.api.readCommandView(asked).then(
                // With checkboxes, Changes has no separate lists of staged and unstaged files.
                (view) =>
                    view?.kind === 'changes' && view.list !== null && fileListStyle === 'checkboxes'
                        ? null
                        : view,
                () => null
            ),
        [fileListStyle]
    )

    useEffect(() => {
        if (!isAsked) return
        let isStale = false
        void read(line).then((view) => {
            if (!isStale) setAnswered({ line, view })
        })
        return () => {
            isStale = true
        }
    }, [line, isAsked, read])

    const cancelHold = useCallback(() => hold.current(), [])
    useEffect(() => cancelHold, [line, cancelHold])

    const isAnswered = isAsked && answered?.line === line

    return {
        view: isAnswered ? answered.view : null,
        isPending: isAsked && !isAnswered,
        holdEnter(then) {
            cancelHold()
            let isOver = false
            const finish = (view: CommandView | null): void => {
                if (isOver) return
                isOver = true
                clearTimeout(timer)
                then(view)
            }
            const timer = setTimeout(() => finish(null), ANSWER_WAIT_MILLISECONDS)
            hold.current = () => {
                isOver = true
                clearTimeout(timer)
            }
            void read(line).then(finish)
        },
        cancelHold
    }
}

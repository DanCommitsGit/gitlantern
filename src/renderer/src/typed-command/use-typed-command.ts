import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { TypedCommandState } from '../../../shared/typed-command/typed-command-state'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { isDialogOpen } from '../open-dialogs'
import { useSettings } from '../settings/settings-context'
import { endWhileClosed } from './command-end'
import type { TypedCommandHold } from './typed-command-hold'

export interface TypedCommandSession {
    /** The running command, or the one that ended and is still shown in the box or the banner. */
    command: TypedCommandState | null
    /** Whether the command changes something and still runs. */
    isChanging: boolean
    isBoxOpen: boolean
    hold: RefObject<TypedCommandHold>
    /** Set when the box should open with the focus on the command's output. */
    isOutputWanted: RefObject<boolean>
    /** Lets the banner and a failed command open the box. */
    registerBox(open: () => void): () => void
    showOutput(): void
    boxOpened(): void
    boxClosed(): void
    dismiss(): void
    stop(): void
}

function report(error: unknown): void {
    raiseNotification('error', errorMessage(error))
}

function isTextFieldFocused(): boolean {
    const focused = document.activeElement
    if (focused instanceof HTMLInputElement) return !['checkbox', 'radio', 'button'].includes(focused.type)
    return (
        focused instanceof HTMLTextAreaElement ||
        (focused instanceof HTMLElement && focused.isContentEditable)
    )
}

/** The typed command of the open repository, shared by the Search commands box and the banner. */
export function useTypedCommand(onRecord: (record: CommandRecord) => void): TypedCommandSession {
    const [command, setCommand] = useState<TypedCommandState | null>(null)
    const [isBoxOpen, setIsBoxOpen] = useState(false)
    const commandRef = useRef<TypedCommandState | null>(null)
    const isBoxOpenRef = useRef(false)
    const openBox = useRef<(() => void) | null>(null)
    const hold = useRef<TypedCommandHold>('free')
    const isOutputWanted = useRef(false)
    // A reading command stopped when its box closed. Nothing more of it is shown.
    const droppedId = useRef<string | null>(null)
    const { commandOutput } = useSettings().settings

    const show = useCallback((state: TypedCommandState | null): void => {
        commandRef.current = state
        setCommand(state)
    }, [])

    const showOutput = useCallback((): void => {
        isOutputWanted.current = true
        openBox.current?.()
    }, [])

    const apply = useEffectEvent((state: TypedCommandState) => {
        if (state.id === droppedId.current) return
        if (state.isRunning && !state.onlyReads) hold.current = 'held'
        else if (hold.current === 'held') hold.current = 'read-next'
        show(state)
        if (state.isRunning || isBoxOpenRef.current) return
        const next = endWhileClosed(state, {
            showOutput: commandOutput,
            isDialogOpen: isDialogOpen(),
            isInTextField: isTextFieldFocused()
        })
        if (next === 'forget') show(null)
        if (next === 'open') showOutput()
    })

    useEffect(() => {
        let hasHeard = false
        const unsubscribe = window.api.onTypedCommandChanged((state) => {
            hasHeard = true
            apply(state)
        })
        // After the window reloads. A command that already ended isn't shown again.
        window.api.readTypedCommand().then((state) => {
            if (!hasHeard && state?.isRunning) apply(state)
        }, report)
        return unsubscribe
    }, [])

    useEffect(() => window.api.onTypedCommandRecord(onRecord), [onRecord])

    const actions = useMemo(
        () => ({
            registerBox(open: () => void) {
                openBox.current = open
                return () => {
                    openBox.current = null
                }
            },
            boxOpened() {
                isBoxOpenRef.current = true
                setIsBoxOpen(true)
            },
            boxClosed() {
                isBoxOpenRef.current = false
                isOutputWanted.current = false
                setIsBoxOpen(false)
                const current = commandRef.current
                if (current === null || (current.isRunning && !current.onlyReads)) return
                if (current.isRunning) {
                    droppedId.current = current.id
                    window.api.stopTypedCommand(current.id).catch(report)
                }
                show(null)
            },
            dismiss: () => show(null),
            stop() {
                if (commandRef.current) window.api.stopTypedCommand(commandRef.current.id).catch(report)
            }
        }),
        [show]
    )

    return {
        command,
        isChanging: command !== null && command.isRunning && !command.onlyReads,
        isBoxOpen,
        hold,
        isOutputWanted,
        showOutput,
        ...actions
    }
}

import { useEffect, useRef, useState } from 'react'
import type {
    RepositoryProgramSummary,
    TypedCommandOptions,
    TypedCommandQuestion
} from '../../../shared/gitlantern-api'
import { errorMessage } from '../error-message'

export type RunPhase =
    | { kind: 'editing' }
    | { kind: 'checking' }
    | { kind: 'question'; question: TypedCommandQuestion; options: TypedCommandOptions }
    | {
          kind: 'untrusted'
          folder: string
          programs: RepositoryProgramSummary[]
          options: TypedCommandOptions
      }

const EDITING: RunPhase = { kind: 'editing' }
const NOTHING_CONFIRMED: TypedCommandOptions = { confirmedQuestions: [], trustedFolders: [] }

export interface RunTypedCommand {
    phase: RunPhase
    // Why the line was refused, shown where the explanation goes.
    refusal: string | null
    run(line: string, options?: TypedCommandOptions): void
    /** Goes back to editing the line, and cancels a check that runs. */
    edit(): void
}

/** Takes a typed line through the questions asked before it runs. */
export function useRunTypedCommand(onStarted: () => void): RunTypedCommand {
    const [phase, setPhase] = useState(EDITING)
    const [refusal, setRefusal] = useState<string | null>(null)
    // Tells the check that runs now from one that was cancelled and still has to resolve. Null while none runs.
    const currentCheck = useRef<symbol | null>(null)

    function cancelCheck(): void {
        if (currentCheck.current === null) return
        currentCheck.current = null
        void window.api.cancelTypedCommandCheck()
    }

    // Closing the box leaves no place for a question, so the check ends with the box.
    useEffect(() => cancelCheck, [])

    async function run(line: string, options = NOTHING_CONFIRMED): Promise<void> {
        if (currentCheck.current !== null) return
        const check = Symbol()
        currentCheck.current = check
        setRefusal(null)
        setPhase({ kind: 'checking' })
        try {
            const result = await window.api.runTypedCommand(line, options)
            if (currentCheck.current !== check) return
            if (result.kind === 'question') {
                setPhase({ kind: 'question', question: result.question, options })
            } else if (result.kind === 'untrusted') {
                setPhase({ kind: 'untrusted', folder: result.folder, programs: result.programs, options })
            } else {
                setPhase(EDITING)
                if (result.kind === 'started') onStarted()
            }
        } catch (error) {
            if (currentCheck.current !== check) return
            setPhase(EDITING)
            setRefusal(errorMessage(error))
        }
        currentCheck.current = null
    }

    return {
        phase,
        refusal,
        run: (line, options) => void run(line, options),
        edit() {
            cancelCheck()
            setPhase(EDITING)
            setRefusal(null)
        }
    }
}

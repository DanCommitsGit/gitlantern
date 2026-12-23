import { useEffect, useState } from 'react'
import type { CommandOutput } from '../../shared/rebase-command'

// How often the output of a running command is read again.
const READ_INTERVAL_MILLISECONDS = 500

/** What the running or last command of a rebase printed. undefined until it has been read, null when there is none. */
export function useCommandOutput(refreshCount: number, isRunning: boolean): CommandOutput | null | undefined {
    const [output, setOutput] = useState<CommandOutput | null | undefined>(undefined)

    useEffect(() => {
        let isCurrent = true
        function read(): void {
            window.api.readCommandOutput().then(
                (next) => {
                    // A rebase that is over has no files left, and the output read last stays.
                    if (isCurrent) setOutput((previous) => next ?? previous ?? null)
                },
                () => {}
            )
        }
        read()
        const timer = isRunning ? setInterval(read, READ_INTERVAL_MILLISECONDS) : undefined
        return () => {
            isCurrent = false
            clearInterval(timer)
        }
    }, [refreshCount, isRunning])

    return output
}

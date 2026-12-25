import { useMemo } from 'react'
import { ansiRuns } from '../typed-command/ansi-text'

/** Command output with the colors git gave it. */
export function AnsiText({ text }: { text: string }): React.JSX.Element {
    const runs = useMemo(() => ansiRuns(text), [text])
    return (
        <>
            {runs.map((run, index) =>
                run.className === '' ? (
                    run.text
                ) : (
                    <span key={index} className={run.className}>
                        {run.text}
                    </span>
                )
            )}
        </>
    )
}

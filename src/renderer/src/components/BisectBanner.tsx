import { useContext, useRef, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { bisectAction } from '../../../shared/git-actions'
import type { BisectStep } from '../../../shared/gitlantern-api'
import type { Bisect } from '../../../shared/repository-types'
import { bisectBannerText, bisectButtons, endWarning } from '../bisect-text'
import { bisectRows } from '../command-search/bisect-search-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { bisectStep } from '../operation-actions'
import { RepositoryLockContext } from '../repository-lock'
import { CommandButton } from './CommandButton'
import { ConfirmOperationDialog } from './ConfirmOperationDialog'
import { RunningLabel } from './RunningLabel'

interface BisectBannerProps {
    bisect: Bisect
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
    onShowCommit(commitHash: string): void
}

/** Says where the running `git bisect` stands, with the buttons that move it on. */
export function BisectBanner({ bisect, runCommand, onShowCommit }: BisectBannerProps): React.JSX.Element {
    const [runningStep, setRunningStep] = useState<BisectStep | null>(null)
    // A second click before the buttons turn off would mark the commit git checks out next.
    const isRunning = useRef(false)
    const [isConfirmingEnd, setIsConfirmingEnd] = useState(false)
    const lockReason = useContext(RepositoryLockContext)
    const { title, details } = bisectBannerText(bisect)
    const buttons = bisectButtons(bisect)
    const warning = endWarning(bisect)

    async function run(step: BisectStep): Promise<void> {
        if (isRunning.current) return
        isRunning.current = true
        setRunningStep(step)
        try {
            await bisectStep(runCommand, step)
        } finally {
            isRunning.current = false
            setRunningStep(null)
        }
    }

    function press(step: BisectStep): void {
        if (step === 'reset' && warning !== null) setIsConfirmingEnd(true)
        else void run(step)
    }

    const showCommit = bisect.step === 'found' ? () => onShowCommit(bisect.commitHash) : null
    useSearchActions(() =>
        bisectRows(title, buttons, {
            isDisabled: runningStep !== null || lockReason !== null,
            note: lockReason,
            onPress: press,
            onShowCommit: showCommit
        })
    )

    return (
        <div className="banner banner-warning flex flex-none items-center gap-3 rounded-none">
            <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="font-semibold">{title}</span>
                {details.map((detail) => ` · ${detail}`)}
            </span>
            {showCommit && (
                <button className="button flex-none" type="button" onClick={showCommit}>
                    Show commit
                </button>
            )}
            {buttons.map((button) => (
                <CommandButton
                    key={button.step}
                    className="button flex-none disabled:data-running:cursor-progress disabled:data-running:opacity-100"
                    data-running={runningStep === button.step || undefined}
                    disabled={runningStep !== null}
                    // aria-disabled rather than disabled, so hover and focus still show the reason.
                    aria-disabled={button.blockedReason !== null || undefined}
                    note={button.blockedReason ?? undefined}
                    preview={button.preview}
                    onClick={() => button.blockedReason === null && press(button.step)}
                >
                    {runningStep === button.step ? (
                        <RunningLabel label={button.runningLabel} />
                    ) : (
                        button.label
                    )}
                </CommandButton>
            ))}
            {isConfirmingEnd && warning !== null && (
                <ConfirmOperationDialog
                    title="End the bisect?"
                    description={warning}
                    action={bisectAction('reset')}
                    keepLabel="Keep bisecting"
                    confirmLabel="End bisect"
                    onKeepGoing={() => setIsConfirmingEnd(false)}
                    onConfirm={() => {
                        setIsConfirmingEnd(false)
                        void run('reset')
                    }}
                />
            )}
        </div>
    )
}

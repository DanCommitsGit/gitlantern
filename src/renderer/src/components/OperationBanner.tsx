import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { abortOperationAction, continueOperationAction } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { GLOSSARY } from '../glossary'
import { abortOperation, continueOperation } from '../operation-actions'
import { operationBannerText } from '../operation-text'
import type { CommitMessage } from '../use-amend'
import { AbortOperationDialog } from './AbortOperationDialog'
import { CommandButton } from './CommandButton'
import { Hint } from './Hint'

interface OperationBannerProps {
    status: RepositoryStatus
    // The commit form's message, which Continue commits with.
    message: CommitMessage
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
}

/** Shows the merge, rebase, cherry-pick or revert git stopped in, or other conflicts. */
export function OperationBanner({
    status,
    message,
    runCommand
}: OperationBannerProps): React.JSX.Element | null {
    const [isConfirmingAbort, setIsConfirmingAbort] = useState(false)
    const conflictCount = status.unstaged.filter((change) => change.status === 'U').length
    const { operation } = status
    const text = operationBannerText(operation, conflictCount)
    if (text === null) return null

    return (
        <div className="banner banner-warning flex flex-none items-center gap-3 rounded-none">
            <span className="min-w-0 flex-1">
                <span className="font-semibold">
                    {operation?.inPlace === undefined ? (
                        text.title
                    ) : (
                        <Hint entry={GLOSSARY.interactiveRebase}>{text.title}</Hint>
                    )}
                </span>
                {text.details.map((detail) => ` · ${detail}`)}
            </span>
            {operation && (
                <>
                    <CommandButton
                        className="button"
                        preview={previewAction(
                            abortOperationAction(operation.kind),
                            `Stops the ${operation.kind} and puts everything back as it was before`
                        )}
                        onClick={() => {
                            if (operation.changedSinceStopCount === 0) void abortOperation(runCommand)
                            else setIsConfirmingAbort(true)
                        }}
                    >
                        Abort
                    </CommandButton>
                    <CommandButton
                        className="button"
                        disabled={conflictCount > 0 || message.summary.trim() === ''}
                        preview={previewAction(
                            continueOperationAction(operation.kind),
                            `Commits with the message in the commit form and continues the ${operation.kind}`
                        )}
                        onClick={() => void continueOperation(runCommand, message)}
                    >
                        Continue
                    </CommandButton>
                </>
            )}
            {operation && isConfirmingAbort && (
                <AbortOperationDialog
                    operation={operation}
                    onKeepGoing={() => setIsConfirmingAbort(false)}
                    onAbort={() => {
                        setIsConfirmingAbort(false)
                        void abortOperation(runCommand)
                    }}
                />
            )}
        </div>
    )
}

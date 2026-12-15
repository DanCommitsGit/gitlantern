import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useState } from 'react'
import { formatCommand, RESET_MODES, resetAction, type ResetMode } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import { shortHashOf } from '../../../shared/short-hash'
import { filesLostByHardReset } from '../hard-reset-files'
import { DimWindowControls } from './DimWindowControls'

const MODE_NAMES: Record<ResetMode, string> = { keep: 'Keep', soft: 'Soft', mixed: 'Mixed', hard: 'Hard' }

function modeSentence(mode: ResetMode, shortHash: string): string {
    switch (mode) {
        case 'keep':
            return `Your files change to match ${shortHash}, but changes you haven't committed stay.`
        case 'soft':
            return `The commits after ${shortHash} become staged changes.`
        case 'mixed':
            return `The commits after ${shortHash} and your staged changes become unstaged changes.`
        case 'hard':
            return `Your files change to match ${shortHash}.`
    }
}

interface ResetBranchDialogProps {
    commitHash: string
    // null when HEAD isn't on a branch.
    branchName: string | null
    status: RepositoryStatus
    // True adds Keep as the first option, picked at first. Without it, Mixed is picked.
    offersKeep: boolean
    onReset(request: { mode: ResetMode; commitHash: string }): void
    onCancel(): void
}

export function ResetBranchDialog({
    commitHash,
    branchName,
    status,
    offersKeep,
    onReset,
    onCancel
}: ResetBranchDialogProps): React.JSX.Element {
    const [mode, setMode] = useState<ResetMode>(offersKeep ? 'keep' : 'mixed')
    const shortHash = shortHashOf(commitHash)
    const lostFiles = filesLostByHardReset(status)
    const losesChanges = mode === 'hard' && lostFiles.length > 0

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        Reset {branchName ?? 'HEAD'} to {shortHash}
                    </AlertDialog.Title>
                    <div className="flex flex-col gap-3" role="radiogroup" aria-label="Reset mode">
                        {RESET_MODES.filter((resetMode) => offersKeep || resetMode !== 'keep').map(
                            (resetMode) => (
                                <label key={resetMode} className="flex items-start gap-2">
                                    <input
                                        className="mt-1"
                                        type="radio"
                                        name="reset-mode"
                                        checked={mode === resetMode}
                                        onChange={() => setMode(resetMode)}
                                    />
                                    <span className="flex min-w-0 flex-col gap-1">
                                        <span>
                                            <span className="font-semibold">{MODE_NAMES[resetMode]}</span>{' '}
                                            <span className="text-ink-2">
                                                {modeSentence(resetMode, shortHash)}
                                            </span>
                                        </span>
                                        <span className="font-mono text-code text-ink-3">
                                            {formatCommand(
                                                resetAction({ mode: resetMode, commitHash }).typedArguments
                                            )}
                                        </span>
                                        {resetMode === 'hard' && lostFiles.length > 0 && (
                                            <span className="flex flex-col gap-1">
                                                <span className="text-small text-ink-2">
                                                    Changes to these files are lost:
                                                </span>
                                                <span className="output max-h-32 overflow-y-auto">
                                                    {lostFiles.join('\n')}
                                                </span>
                                            </span>
                                        )}
                                    </span>
                                </label>
                            )
                        )}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button
                            className={losesChanges ? 'button button-danger' : 'button button-primary'}
                            type="button"
                            onClick={() => onReset({ mode, commitHash })}
                        >
                            {losesChanges
                                ? `Reset and lose changes to ${lostFiles.length} ${lostFiles.length === 1 ? 'file' : 'files'}`
                                : 'Reset'}
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}

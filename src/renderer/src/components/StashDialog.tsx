import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useState, type FormEvent } from 'react'
import { countOf } from '../../../shared/count-text'
import { stashAction } from '../../../shared/git-actions'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { StashRequest } from '../../../shared/stash-plan'
import { raiseNotification } from '../notifications/raise-notification'
import { errorMessage } from '../error-message'
import { useSettings } from '../settings/settings-context'
import { initialTicksOf, stashChoicesOf } from '../stash-choices'
import { tryPlanStash } from '../stash-command'
import type { StashDialogState } from '../use-stash-actions'
import { DimWindowControls } from './DimWindowControls'
import { StashCommand } from './StashCommand'
import { StashFileList } from './StashFileList'
import { StashOptions } from './StashOptions'

interface StashDialogProps {
    state: StashDialogState
    status: RepositoryStatus
    onStash(request: StashRequest): void
    onCancel(): void
}

export function StashDialog({ state, status, onStash, onCancel }: StashDialogProps): React.JSX.Element {
    const { stashUntrackedFiles } = useSettings().settings
    const [message, setMessage] = useState('')
    const [keepStaged, setKeepStaged] = useState(false)
    const [showIgnored, setShowIgnored] = useState(false)
    const [ignoredPaths, setIgnoredPaths] = useState<string[]>([])
    const [tickedPaths, setTickedPaths] = useState<ReadonlySet<string>>(
        () =>
            new Set(
                state.kind === 'files'
                    ? (state.paths ?? initialTicksOf(stashChoicesOf(status, []), stashUntrackedFiles))
                    : []
            )
    )

    useEffect(() => {
        if (!showIgnored) return
        window.api
            .readIgnoredPaths()
            .then(setIgnoredPaths)
            .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }, [showIgnored])

    const isStagedOnly = state.kind === 'staged'
    const choices = stashChoicesOf(status, showIgnored ? ignoredPaths : [])
    // A ticked file that is no longer listed, such as an ignored one once ignored files are hidden, is left out.
    const pickedPaths = choices.map(({ path }) => path).filter((path) => tickedPaths.has(path))
    const fileCount = isStagedOnly ? status.staged.length : pickedPaths.length
    const request: StashRequest = {
        message: message.trim(),
        files: isStagedOnly ? 'staged' : pickedPaths,
        keepStaged: !isStagedOnly && keepStaged
    }
    const { plan, problem } = fileCount === 0 ? { plan: null, problem: null } : tryPlanStash(request, status)
    // Typed with paths, git stash also takes other files' staged changes. The app leaves them.
    const leavesOtherStagedChanges =
        plan?.kind === 'picked' && status.staged.some((change) => !pickedPaths.includes(change.path))

    function tick(paths: string[], isTicked: boolean): void {
        const next = new Set(tickedPaths)
        for (const path of paths) {
            if (isTicked) next.add(path)
            else next.delete(path)
        }
        setTickedPaths(next)
    }

    function stash(event: FormEvent): void {
        event.preventDefault()
        if (plan !== null) onStash(request)
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog w-130">
                    <form className="flex min-h-0 flex-col gap-3" onSubmit={stash}>
                        <AlertDialog.Title className="text-title">
                            {isStagedOnly ? 'Stash staged changes' : 'Stash changes'}
                        </AlertDialog.Title>
                        <input
                            className="input"
                            aria-label="Message"
                            placeholder="Message (optional)"
                            autoFocus
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                        />
                        {!isStagedOnly && (
                            <StashFileList choices={choices} tickedPaths={tickedPaths} onTick={tick} />
                        )}
                        <StashCommand action={plan?.action ?? stashAction(request.message, false)} />
                        {leavesOtherStagedChanges && (
                            <p className="text-small text-ink-2">
                                The command you&apos;d type also stashes your other staged changes.
                            </p>
                        )}
                        {problem !== null && <p className="text-small text-danger">{problem}</p>}
                        <div className="flex items-center gap-2">
                            {!isStagedOnly && (
                                <StashOptions
                                    keepStaged={keepStaged}
                                    showIgnored={showIgnored}
                                    onKeepStagedChange={setKeepStaged}
                                    onShowIgnoredChange={setShowIgnored}
                                />
                            )}
                            <span className="flex-1" />
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={plan === null}>
                                Stash {countOf(fileCount, 'file')}
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}

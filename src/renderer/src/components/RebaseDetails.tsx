import type { Ref } from 'react'
import type { CommitDetailPlace } from '../../../shared/settings'
import type { ListEditAction, ListEditState } from '../list-edit-state'
import { messageOf, runMessage, runsOf } from '../rebase-list-request'
import { CommandDetails } from './CommandDetails'
import { CommitDetail } from './CommitDetail'
import { CommitMessageFields } from './CommitMessageFields'
import { CommitByline, CommitMessageText } from './CommitSummary'

interface RebaseDetailsProps {
    state: ListEditState
    place: CommitDetailPlace
    // The selected row when it is a command, otherwise null.
    commandRow: { id: string; command: string } | null
    isLocked: boolean
    summaryRef: Ref<HTMLTextAreaElement>
    dispatch(action: ListEditAction): void
}

/** The message, files and diff of the last clicked row. */
export function RebaseDetails({
    state,
    place,
    commandRow,
    isLocked,
    summaryRef,
    dispatch
}: RebaseDetailsProps): React.JSX.Element {
    if (commandRow !== null) {
        return (
            <CommandDetails
                key={commandRow.id}
                command={commandRow.command}
                disabled={isLocked}
                onChange={(command) => dispatch({ type: 'type-command', id: commandRow.id, command })}
            />
        )
    }
    const row = state.knownRows.get(state.shownHash!)!
    const line = state.lines.find((candidate) => candidate.commitHash === row.hash)!
    const squash = runsOf(state.lines).find(
        (run) =>
            run.folded.length > 0 &&
            [run.target, ...run.folded].some((member) => member.commitHash === row.hash)
    )
    const hasOwnFields = line.kind === 'commit' && (line.action === 'pick' || line.action === 'reword')

    return (
        <CommitDetail
            commit={row}
            place={place}
            canReword={false}
            summary={
                squash !== undefined || hasOwnFields ? (
                    <div className="flex max-h-7/10 flex-none flex-col gap-2 overflow-auto border-b border-line p-3">
                        {squash !== undefined && <h2 className="text-head">Message after the squash</h2>}
                        {/* A merge can't be given a message, so rows folded into one can't either. */}
                        {squash?.target.kind === 'merge' ? (
                            <CommitMessageText {...runMessage(state, squash)} />
                        ) : (
                            <CommitMessageFields
                                idPrefix="rebase"
                                message={
                                    squash === undefined
                                        ? messageOf(state, row.hash)
                                        : runMessage(state, squash)
                                }
                                disabled={isLocked}
                                summaryRef={summaryRef}
                                onChange={(message) =>
                                    dispatch(
                                        squash === undefined
                                            ? { type: 'type-message', commitHash: row.hash, message }
                                            : {
                                                  type: 'type-squash-message',
                                                  commitHash: squash.target.commitHash,
                                                  message
                                              }
                                    )
                                }
                            />
                        )}
                        <CommitByline commit={row} />
                    </div>
                ) : undefined
            }
        />
    )
}

import { useCallback, useState } from 'react'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { RepositoryStatus } from '../../shared/repository-types'
import type { NewHashes, RewriteBlock } from '../../shared/rewrite-types'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'
import type { RewordActions } from './reword-actions'
import { rewriteBlockedReason } from './rewrite-text'

export interface Reword {
    actions: RewordActions
    // The commit the Reword dialog is open for, or null when it's closed.
    dialogCommitHash: string | null
    close(): void
    // The hashes the last reword changed. Each reword makes a new object.
    newHashes: NewHashes | null
    finish(newHashes: NewHashes): void
}

export function useReword(status: RepositoryStatus | null): Reword {
    const [dialogCommitHash, setDialogCommitHash] = useState<string | null>(null)
    const [newHashes, setNewHashes] = useState<NewHashes | null>(null)
    // Keyed by the commit and HEAD, so an answer read before HEAD moved is no longer used.
    const [blocks, setBlocks] = useState<ReadonlyMap<string, RewriteBlock | null>>(new Map())
    const headHash = status?.headHash ?? null

    const readBlock = useCallback(
        (commitHash: string) => {
            window.api.readRewriteBlocks(commitHash).then(
                ({ reword }) => setBlocks((known) => new Map(known).set(`${commitHash} ${headHash}`, reword)),
                (error: unknown) =>
                    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitActions)
            )
        },
        [headHash]
    )

    return {
        actions: {
            blockedReason: (commitHash) =>
                rewriteBlockedReason(
                    blocks.get(`${commitHash} ${headHash}`) ?? null,
                    status?.operation?.kind ?? null,
                    status?.branchName ?? null
                ),
            readBlock,
            open: setDialogCommitHash
        },
        dialogCommitHash,
        close: () => setDialogCommitHash(null),
        newHashes,
        finish: (changedHashes) => {
            setNewHashes(changedHashes)
            setDialogCommitHash(null)
        }
    }
}

import { useCallback, useState } from 'react'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { RepositoryStatus } from '../../shared/repository-types'
import type { RewriteBlock, RewriteKind } from '../../shared/rewrite-blocks'
import type { DropResult, NewHashes } from '../../shared/rewrite-types'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'
import type { RewriteActions } from './rewrite-actions'
import { rewriteBlockedReason } from './rewrite-text'

export interface StoppedDrop {
    commitHash: string
    // Git's message.
    output: string
    hasConflicts: boolean
}

export interface Rewrite {
    actions: RewriteActions
    // The open Reword, Squash or Drop dialog, or null when all are closed.
    dialog: { kind: RewriteKind; commitHash: string } | null
    close(): void
    // The hashes the last rewrite changed. Each rewrite makes a new object.
    newHashes: NewHashes | null
    finish(newHashes: NewHashes): void
    // The drop that git stopped partway through, while its dialog is open.
    stoppedDrop: StoppedDrop | null
    showStoppedDrop(commitHash: string, result: DropResult): void
    closeStoppedDrop(): void
}

export function useRewrite(status: RepositoryStatus | null): Rewrite {
    const [dialog, setDialog] = useState<Rewrite['dialog']>(null)
    const [newHashes, setNewHashes] = useState<NewHashes | null>(null)
    // Keyed by the kind, commit and HEAD, so an answer read before HEAD moved is no longer used.
    const [blocks, setBlocks] = useState<ReadonlyMap<string, RewriteBlock | null>>(new Map())
    const headHash = status?.headHash ?? null
    const [stoppedDrop, setStoppedDrop] = useState<StoppedDrop | null>(null)

    const readBlock = useCallback(
        (kind: RewriteKind, commitHash: string) => {
            window.api.readRewriteBlock(kind, commitHash).then(
                (block) =>
                    setBlocks((known) => new Map(known).set(`${kind} ${commitHash} ${headHash}`, block)),
                (error: unknown) =>
                    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitActions)
            )
        },
        [headHash]
    )

    return {
        actions: {
            blockedReason: (kind, commitHash) =>
                rewriteBlockedReason(
                    kind,
                    blocks.get(`${kind} ${commitHash} ${headHash}`) ?? null,
                    status?.operation?.kind ?? null,
                    status?.branchName ?? null
                ),
            readBlock,
            open: (kind, commitHash) => setDialog({ kind, commitHash })
        },
        dialog,
        close: () => setDialog(null),
        newHashes,
        stoppedDrop,
        showStoppedDrop: (commitHash, { record, hasConflicts }) => {
            setStoppedDrop({ commitHash, output: record.output, hasConflicts })
            setDialog(null)
        },
        closeStoppedDrop: () => setStoppedDrop(null),
        finish: (changedHashes) => {
            setNewHashes(changedHashes)
            setDialog(null)
        }
    }
}

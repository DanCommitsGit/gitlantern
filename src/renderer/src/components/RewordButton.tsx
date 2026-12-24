import { Pencil } from 'lucide-react'
import { useContext, useEffect } from 'react'
import { RewriteContext } from '../rewrite-actions'
import { REWORD_EXPLANATION } from '../rewrite-text'
import { TextTooltip } from './TextTooltip'

export function RewordButton({ commitHash }: { commitHash: string }): React.JSX.Element {
    const { blockedReason, readBlock, open } = useContext(RewriteContext)
    const reason = blockedReason('reword', commitHash)

    // readBlock changes when HEAD moves.
    useEffect(() => readBlock('reword', commitHash), [commitHash, readBlock])

    return (
        <TextTooltip text={reason ?? REWORD_EXPLANATION}>
            <button
                className="button flex-none aria-disabled:cursor-not-allowed aria-disabled:text-ink-3"
                type="button"
                aria-disabled={reason !== null}
                onClick={() => reason === null && open('reword', commitHash)}
            >
                <Pencil className="size-4 flex-none" aria-hidden="true" />
                <span className="centered-label">Reword…</span>
            </button>
        </TextTooltip>
    )
}

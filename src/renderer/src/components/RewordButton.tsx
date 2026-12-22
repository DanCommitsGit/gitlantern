import { Pencil } from 'lucide-react'
import { useContext, useEffect } from 'react'
import { RewordContext } from '../reword-actions'
import { REWORD_EXPLANATION } from '../rewrite-text'
import { TextTooltip } from './TextTooltip'

export function RewordButton({ commitHash }: { commitHash: string }): React.JSX.Element {
    const { blockedReason, readBlock, open } = useContext(RewordContext)
    const reason = blockedReason(commitHash)

    // readBlock changes when HEAD moves.
    useEffect(() => readBlock(commitHash), [commitHash, readBlock])

    return (
        <TextTooltip text={reason ?? REWORD_EXPLANATION}>
            <button
                className="button flex-none aria-disabled:cursor-not-allowed aria-disabled:text-ink-3"
                type="button"
                aria-disabled={reason !== null}
                onClick={() => reason === null && open(commitHash)}
            >
                <Pencil className="size-4 flex-none" aria-hidden="true" />
                <span className="centered-label">Reword…</span>
            </button>
        </TextTooltip>
    )
}

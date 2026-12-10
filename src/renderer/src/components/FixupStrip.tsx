import { Combine, Wrench, X } from 'lucide-react'
import { shortHashOf } from '../../../shared/short-hash'
import type { FixupTarget } from '../commit-form-request'

interface FixupStripProps {
    target: FixupTarget
    onCancel(): void
}

// Shows above the summary while the commit form makes a fixup or squash commit.
export function FixupStrip({ target, onCancel }: FixupStripProps): React.JSX.Element {
    const Icon = target.kind === 'fixup' ? Wrench : Combine
    const label = `${target.kind === 'fixup' ? 'Fixup' : 'Squash'} for ${shortHashOf(target.commitHash)}: ${target.subject}`
    return (
        <div className="banner flex items-center gap-2 bg-info-tint py-1 pr-1 text-info">
            <Icon className="size-4 flex-none" />
            <span className="centered-label flex-1">{label}</span>
            <button
                className="button button-quiet button-icon flex-none"
                type="button"
                aria-label={`Cancel the ${target.kind} commit`}
                onClick={onCancel}
            >
                <X className="size-4" />
            </button>
        </div>
    )
}

import { useState } from 'react'
import type { Stash } from '../../../shared/repository-types'
import { formatDateAgo } from '../time-ago'

interface StashRowProps {
    stash: Stash
    onShow(): void
}

export function StashRow({ stash, onShow }: StashRowProps): React.JSX.Element {
    const [now] = useState(() => Date.now())
    const age = formatDateAgo(Date.parse(stash.authorDate), now)
    const details = stash.branchName !== null ? `${stash.branchName} · ${age}` : age

    return (
        <div className="flex min-h-9 flex-col justify-center py-0.5 pr-3 pl-8.5">
            <button className="min-w-0 cursor-pointer truncate text-left" type="button" onClick={onShow}>
                {stash.message}
            </button>
            <span className="truncate text-small text-ink-2">{details}</span>
        </div>
    )
}

import type { Commit } from '../../../shared/history-types'
import { useNow } from '../use-now'
import { OldStashRow } from './OldStashRow'

interface OldStashListProps {
    stashes: readonly Commit[]
    selectedHash: string | null
    isRunning: boolean
    onSelect(commitHash: string): void
    onPutBack(commitHash: string): void
}

export function OldStashList({
    stashes,
    selectedHash,
    isRunning,
    onSelect,
    onPutBack
}: OldStashListProps): React.JSX.Element {
    const now = useNow()
    return (
        <div className="list-scroll">
            <ul>
                {stashes.map((stash) => (
                    <OldStashRow
                        key={stash.hash}
                        stash={stash}
                        isSelected={stash.hash === selectedHash}
                        isRunning={isRunning}
                        now={now}
                        onSelect={() => onSelect(stash.hash)}
                        onPutBack={() => onPutBack(stash.hash)}
                    />
                ))}
            </ul>
        </div>
    )
}

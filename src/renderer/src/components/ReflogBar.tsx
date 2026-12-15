import { Archive, Unlink } from 'lucide-react'
import type { ReflogSource } from '../../../shared/reflog-types'
import { GLOSSARY } from '../glossary'
import type { ReflogFilter } from '../reflog-filter'
import { DismissButton } from './DismissButton'
import { Hint } from './Hint'
import { ReflogSourcePicker } from './ReflogSourcePicker'

interface ReflogBarProps {
    branchNames: readonly string[]
    remoteBranchNames: readonly string[]
    source: ReflogSource
    filter: ReflogFilter
    onChooseSource(source: ReflogSource): void
    onChooseFilter(filter: ReflogFilter): void
    onClose(): void
}

export function ReflogBar({
    branchNames,
    remoteBranchNames,
    source,
    filter,
    onChooseSource,
    onChooseFilter,
    onClose
}: ReflogBarProps): React.JSX.Element {
    return (
        <div className="flex flex-none flex-wrap items-center gap-2 border-b border-line p-3">
            <h2 className="font-semibold">
                <Hint entry={GLOSSARY.reflog}>Reflog</Hint>
            </h2>
            <ReflogSourcePicker
                branchNames={branchNames}
                remoteBranchNames={remoteBranchNames}
                source={source}
                onChoose={onChooseSource}
            />
            <div className="segmented" role="group" aria-label="Moves shown">
                <button type="button" aria-pressed={filter === 'all'} onClick={() => onChooseFilter('all')}>
                    All
                </button>
                <button type="button" aria-pressed={filter === 'lost'} onClick={() => onChooseFilter('lost')}>
                    <Unlink className="mr-1.5 inline size-4 align-[-3px] text-lamp" aria-hidden="true" />
                    Lost commits
                </button>
                {/* Stashes belong to the repository, not to a branch. */}
                {source.kind === 'head' && (
                    <button
                        type="button"
                        aria-pressed={filter === 'old-stashes'}
                        onClick={() => onChooseFilter('old-stashes')}
                    >
                        <Archive className="mr-1.5 inline size-4 align-[-3px]" aria-hidden="true" />
                        Old stashes
                    </button>
                )}
            </div>
            <span className="min-w-0 flex-1" />
            <DismissButton label="Close reflog" onClick={onClose} />
        </div>
    )
}

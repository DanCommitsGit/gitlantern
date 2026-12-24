import { Archive, Unlink } from 'lucide-react'
import { useId } from 'react'
import type { ReflogSource } from '../../../shared/reflog-types'
import { GLOSSARY } from '../glossary'
import type { ReflogFilter } from '../reflog-filter'
import { useFindCommand } from '../use-find-command'
import { DismissButton } from './DismissButton'
import { Hint } from './Hint'
import { ReflogSourcePicker } from './ReflogSourcePicker'

interface ReflogBarProps {
    isShown: boolean
    branchNames: readonly string[]
    remoteBranchNames: readonly string[]
    source: ReflogSource
    filter: ReflogFilter
    search: string
    onSearch(search: string): void
    searchFocusHandlers: { onFocus(): void; onBlur(): void }
    onChooseSource(source: ReflogSource): void
    onChooseFilter(filter: ReflogFilter): void
    onClose(): void
}

export function ReflogBar({
    isShown,
    branchNames,
    remoteBranchNames,
    source,
    filter,
    search,
    onSearch,
    searchFocusHandlers,
    onChooseSource,
    onChooseFilter,
    onClose
}: ReflogBarProps): React.JSX.Element {
    const searchId = useId()
    const searchRef = useFindCommand(isShown)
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
            <label className="flex w-65 max-w-full items-center gap-2" htmlFor={searchId}>
                <span className="text-small text-ink-2">Search</span>
                <input
                    ref={searchRef}
                    className="input"
                    id={searchId}
                    type="search"
                    placeholder="Message, author or commit"
                    value={search}
                    onChange={(event) => onSearch(event.target.value)}
                    {...searchFocusHandlers}
                />
            </label>
            <DismissButton label="Close reflog" onClick={onClose} />
        </div>
    )
}

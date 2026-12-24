import { GitCompare, ListRestart } from 'lucide-react'
import { useId } from 'react'
import { LOG_SCOPES, type CommitRef, type LogScope } from '../../../shared/history-types'
import type { BranchMenu } from '../branch-menu-items'
import type { CommitLog as CommitLogState } from '../use-commit-log'
import type { CommitMenuActions } from '../commit-menu-items'
import { useSearchFocus } from '../search/use-search-focus'
import { useFindCommand } from '../use-find-command'
import { CommitTable, type UncommittedChanges } from './CommitTable'
import { DiffMessage } from './DiffMessage'
import { ShortcutTooltip } from './ShortcutTooltip'

const SCOPE_LABELS: Record<LogScope, string> = {
    'all-branches': 'All branches',
    'this-branch': 'This branch',
    'first-parent': 'First parent'
}

interface CommitLogProps {
    isShown: boolean
    log: CommitLogState
    selectedHash: string | null
    // null leaves the row out.
    uncommitted: UncommittedChanges | null
    showGraph: boolean
    // The refs where a graph line takes a new color; see graphColorRefsOf.
    graphColorRefs: readonly CommitRef[]
    // Two lines per commit and no column headings, for a narrow log.
    isCompact: boolean
    branchMenu: BranchMenu
    onSelect(commitHash: string): void
    commitActions: CommitMenuActions
    // Opens the list of branches to compare the current branch with, under `button`.
    onCompare(button: HTMLElement): void
    onOpenReflog(): void
}

export function CommitLog({
    isShown,
    log,
    selectedHash,
    uncommitted,
    showGraph,
    graphColorRefs,
    isCompact,
    branchMenu,
    onSelect,
    commitActions,
    onCompare,
    onOpenReflog
}: CommitLogProps): React.JSX.Element {
    const searchId = useId()
    const searchRef = useFindCommand(isShown)
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    // Lines between search results would join commits that aren't parent and child.
    const isGraphShown = showGraph && log.appliedSearch === ''

    return (
        <>
            <div className="flex flex-none flex-wrap items-center gap-2 border-b border-line p-3">
                <div className="segmented" role="group" aria-label="Commits shown">
                    {LOG_SCOPES.map((logScope) => (
                        <button
                            key={logScope}
                            type="button"
                            aria-pressed={logScope === log.scope}
                            onClick={() => log.chooseScope(logScope)}
                        >
                            {SCOPE_LABELS[logScope]}
                        </button>
                    ))}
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
                        value={log.search}
                        onChange={(event) => log.setSearch(event.target.value)}
                        {...focusHandlers}
                    />
                </label>
                <button
                    className="button flex-none"
                    type="button"
                    onClick={(event) => onCompare(event.currentTarget)}
                >
                    <GitCompare className="size-4" aria-hidden="true" />
                    <span className="centered-label">Compare…</span>
                </button>
                <ShortcutTooltip command="showReflog">
                    <button className="button flex-none" type="button" onClick={onOpenReflog}>
                        <ListRestart className="size-4" aria-hidden="true" />
                        <span className="centered-label">Reflog</span>
                    </button>
                </ShortcutTooltip>
            </div>
            <CommitTable
                commits={log.commits}
                hasMore={log.hasMore}
                loadMore={log.loadMore}
                graph={isGraphShown ? { isFirstParent: log.scope === 'first-parent' } : null}
                colorRefs={graphColorRefs}
                search={{ query: log.appliedSearch, isFocused: isSearchFocused }}
                sideNames={null}
                selectedHash={selectedHash}
                uncommitted={uncommitted}
                isCompact={isCompact}
                emptyMessage={<DiffMessage title="No commits found" message="Nothing matches this search." />}
                branchMenu={branchMenu}
                commitActions={commitActions}
                onSelect={onSelect}
            />
        </>
    )
}

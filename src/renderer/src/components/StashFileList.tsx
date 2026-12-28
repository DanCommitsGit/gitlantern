import { useState } from 'react'
import { fuzzyFilter } from '../../../shared/text-search'
import type { StashChoice } from '../stash-choices'
import { FilePath } from './FilePath'
import { StatusBadge } from './StatusBadge'

interface StashFileListProps {
    choices: StashChoice[]
    tickedPaths: ReadonlySet<string>
    onTick(paths: string[], isTicked: boolean): void
}

/** The stash dialog's search box and tick list. All files ticks or unticks the files the search shows. */
export function StashFileList({ choices, tickedPaths, onTick }: StashFileListProps): React.JSX.Element {
    const [search, setSearch] = useState('')
    const shown = fuzzyFilter(choices, search, ['path'])
    const shownTickedCount = shown.filter((choice) => tickedPaths.has(choice.path)).length
    const isEveryShownTicked = shown.length > 0 && shownTickedCount === shown.length

    return (
        <div className="flex min-h-0 flex-col gap-2">
            <input
                className="input"
                type="search"
                aria-label="Search files"
                placeholder="Search files"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                // Enter in the search box would otherwise make the stash.
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
            />
            <div className="flex max-h-64 min-h-0 flex-col overflow-y-auto rounded-md border border-line">
                <label className="flex min-h-7 flex-none items-center gap-2 border-b border-line px-2.5 text-ink-2">
                    <input
                        className="flex-none accent-ink"
                        type="checkbox"
                        checked={isEveryShownTicked}
                        disabled={shown.length === 0}
                        ref={(input) => {
                            if (input) input.indeterminate = !isEveryShownTicked && shownTickedCount > 0
                        }}
                        onChange={() =>
                            onTick(
                                shown.map(({ path }) => path),
                                !isEveryShownTicked
                            )
                        }
                    />
                    <span className="centered-text">All files</span>
                </label>
                <ul>
                    {shown.map((choice) => (
                        <li key={choice.path}>
                            <label className="flex min-h-7 items-center gap-2 px-2.5 hover:bg-hover">
                                <input
                                    className="flex-none accent-ink"
                                    type="checkbox"
                                    checked={tickedPaths.has(choice.path)}
                                    onChange={(event) => onTick([choice.path], event.target.checked)}
                                />
                                {choice.status === null ? (
                                    <span className="pill bg-hover text-ink-2">
                                        <span className="centered-label">Ignored</span>
                                    </span>
                                ) : (
                                    <StatusBadge status={choice.status} />
                                )}
                                <FilePath path={choice.path} title={choice.path} />
                                {choice.isPartlyStaged && (
                                    <span className="pill flex-none bg-hover text-ink-2">
                                        <span className="centered-label">Partly staged</span>
                                    </span>
                                )}
                            </label>
                        </li>
                    ))}
                </ul>
                {shown.length === 0 && (
                    <p className="px-2.5 py-1.5 text-small text-ink-2">No matching files</p>
                )}
            </div>
        </div>
    )
}

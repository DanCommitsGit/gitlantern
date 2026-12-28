import { Check, ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ReflogSource } from '../../../shared/reflog-types'
import { reflogSourceGroups, reflogSourceKey, reflogSourceLabel } from '../reflog-source-items'
import { HighlightedText } from '../search/SearchHighlight'
import { RefPicker } from './RefPicker'

interface ReflogSourcePickerProps {
    branchNames: readonly string[]
    remoteBranchNames: readonly string[]
    source: ReflogSource
    onChoose(source: ReflogSource): void
}

/** The button that names whose reflog shows, with the picker it opens. */
export function ReflogSourcePicker({
    branchNames,
    remoteBranchNames,
    source,
    onChoose
}: ReflogSourcePickerProps): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)
    const [query, setQuery] = useState('')
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const groups = useMemo(
        () => reflogSourceGroups(query, branchNames, remoteBranchNames),
        [query, branchNames, remoteBranchNames]
    )
    const label = reflogSourceLabel(source)
    const pickedKey = reflogSourceKey({ source, label })

    function close(): void {
        setQuery('')
        setAnchor(null)
    }

    return (
        <>
            <button
                className="button max-w-60 min-w-0 justify-between font-normal"
                type="button"
                aria-label={`Reflog of ${label}`}
                onClick={(event) => setAnchor(event.currentTarget)}
            >
                <span className="centered-label">{label}</span>
                <ChevronDown className="size-4 flex-none text-ink-3" aria-hidden="true" />
            </button>
            <RefPicker
                placement={anchor === null ? null : { anchor, align: 'start' }}
                label="Reflog of"
                emptyText="No matching branch"
                query={query}
                onQueryChange={setQuery}
                groups={groups}
                keyOf={reflogSourceKey}
                onPick={(item) => {
                    close()
                    onChoose(item.source)
                }}
                onClose={close}
                renderItem={(item) => (
                    <>
                        <span className="flex size-4 flex-none items-center">
                            {reflogSourceKey(item) === pickedKey && (
                                <Check className="size-4" role="img" aria-label="Picked" />
                            )}
                        </span>
                        <span
                            className={`centered-text grow wrap-anywhere ${item.source.kind === 'remote' ? 'text-ink-2' : ''}`}
                        >
                            <HighlightedText text={item.label} />
                        </span>
                    </>
                )}
            />
        </>
    )
}

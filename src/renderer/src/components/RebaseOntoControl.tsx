import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { formatCommand } from '../../../shared/git-actions'
import { placeName, type RebasePlace } from '../../../shared/rebase-list'
import type { Branch, RemoteBranch, Tag } from '../../../shared/repository-types'
import { shortHashOf } from '../../../shared/short-hash'
import { useSetCommandPreview, type CommandPreview } from '../command-preview'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { isTypedHash, ontoGroups, placeKey, type OntoItem } from '../onto-picker-items'
import type { RebaseListState } from '../rebase-list-state'
import { REBASE_LIST_EXPLANATION } from '../rebase-list-text'
import { HighlightedText } from '../search/SearchHighlight'
import { useNamedCommit } from '../use-named-commit'
import { RefPicker } from './RefPicker'
import { RelativeTime } from './RelativeTime'
import { TextTooltip } from './TextTooltip'

const LOOKUP_DELAY_MILLISECONDS = 150

interface RebaseOntoControlProps {
    // null until the list has been read.
    state: RebaseListState | null
    branches: Branch[]
    tags: Tag[]
    isDisabled: boolean
    // null rebases onto nothing else.
    onPick(place: RebasePlace | null): void
}

/** The button that names where the list is rebased onto, with the picker it opens. */
export function RebaseOntoControl({
    state,
    branches,
    tags,
    isDisabled,
    onPick
}: RebaseOntoControlProps): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)
    const [query, setQuery] = useState('')
    // When the picker opened, which the ages in it count from.
    const [openedAt, setOpenedAt] = useState(0)
    const [remoteBranches, setRemoteBranches] = useState<RemoteBranch[]>([])
    const setStripPreview = useSetCommandPreview()

    const onto = state?.list.onto ?? null
    const stayHash = state?.stay.baseHash ?? null
    const staySummary = useNamedCommit(stayHash)?.summary ?? null
    const typedText = query.trim()
    const typedCommit = useNamedCommit(
        state !== null && isTypedHash(typedText, state.list.headHash.length) ? typedText : null,
        LOOKUP_DELAY_MILLISECONDS
    )
    const pickedCommit = useNamedCommit(onto?.kind === 'commit' ? onto.name : null)
    const currentBranchName = state?.list.branchName ?? null
    // Memoized, because Autocomplete highlights the first item again whenever the `items` prop changes.
    const groups = useMemo(
        () =>
            ontoGroups(query, {
                stay: { baseHash: stayHash, summary: staySummary },
                branches,
                remoteBranches,
                tags,
                currentBranchName,
                typedCommit,
                pickedCommit,
                picked: onto
            }),
        [
            query,
            stayHash,
            staySummary,
            branches,
            remoteBranches,
            tags,
            currentBranchName,
            typedCommit,
            pickedCommit,
            onto
        ]
    )

    const isOpen = anchor !== null
    useEffect(() => {
        if (!isOpen) return
        let isCurrent = true
        window.api.readRemoteBranches().then(
            (read) => isCurrent && setRemoteBranches(read),
            (error) => raiseNotification('error', errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [isOpen])

    function close(): void {
        setQuery('')
        setStripPreview(null)
        setAnchor(null)
    }

    function previewOf({ place }: OntoItem): CommandPreview {
        const stayName = stayHash === null ? '--root' : shortHashOf(stayHash)
        const typedCommand = formatCommand(['rebase', '-i', place === null ? stayName : placeName(place)])
        return { typedCommand, explanation: REBASE_LIST_EXPLANATION }
    }

    let name = ''
    let hoverText: string | null = null
    if (onto !== null) {
        name = placeName(onto)
        hoverText = name
    } else if (state !== null) {
        name = stayHash === null ? 'the start' : shortHashOf(stayHash)
        hoverText = staySummary
    }

    const button = (
        <button
            className="button min-w-0 font-mono"
            type="button"
            aria-label={`Rebase onto ${name}`}
            disabled={isDisabled}
            onClick={(event) => {
                setOpenedAt(Date.now())
                setAnchor(event.currentTarget)
            }}
        >
            <span className="centered-label">{name}</span>
            <ChevronDown className="size-4 flex-none" aria-hidden="true" />
        </button>
    )

    return (
        <span className="flex max-w-full min-w-0 items-center gap-2">
            <span className="centered-label flex-none text-ink-3">onto</span>
            <TextTooltip text={hoverText}>{button}</TextTooltip>
            <RefPicker
                placement={anchor === null ? null : { anchor, align: 'start' }}
                label="Branch, tag or commit hash"
                query={query}
                onQueryChange={setQuery}
                groups={groups}
                keyOf={placeKey}
                previewOf={previewOf}
                onPick={(item) => {
                    close()
                    onPick(item.place)
                }}
                onClose={close}
                renderItem={(item) => (
                    <>
                        <span className="flex size-4 flex-none items-center">
                            {item.isPicked && <Check className="size-4" role="img" aria-label="Picked" />}
                        </span>
                        <span
                            className={`centered-label ${item.summary === null ? 'grow' : 'flex-none'} ${item.place?.kind === 'remoteBranch' ? 'text-ink-2' : ''}`}
                        >
                            <HighlightedText text={item.label} />
                        </span>
                        {item.summary !== null && (
                            <span className="centered-label grow text-ink-3">{item.summary}</span>
                        )}
                        {item.committedAt !== null && (
                            <RelativeTime
                                className="centered-label -my-1 flex-none py-1 text-small text-ink-3"
                                timestamp={item.committedAt * 1000}
                                now={openedAt}
                            />
                        )}
                    </>
                )}
            />
        </span>
    )
}

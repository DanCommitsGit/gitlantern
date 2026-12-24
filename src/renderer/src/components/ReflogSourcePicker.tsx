import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import type { ReflogSource } from '../../../shared/reflog-types'
import { SelectPositioner } from './popup-positioners'

// A local branch can be named like a remote branch, so the value holds the kind too.
function valueOf(source: ReflogSource): string {
    return source.kind === 'head' ? 'head' : `${source.kind}:${source.name}`
}

function labelOf(source: ReflogSource): string {
    return source.kind === 'head' ? 'HEAD' : source.name
}

function SourceItem({ source }: { source: ReflogSource }): React.JSX.Element {
    return (
        <Select.Item value={valueOf(source)} className="menu-item pl-1.5">
            <span className="flex size-4 flex-none items-center">
                <Select.ItemIndicator>
                    <Check className="size-4" />
                </Select.ItemIndicator>
            </span>
            <Select.ItemText className="min-w-0 wrap-anywhere">{labelOf(source)}</Select.ItemText>
        </Select.Item>
    )
}

interface ReflogSourcePickerProps {
    branchNames: readonly string[]
    remoteBranchNames: readonly string[]
    source: ReflogSource
    onChoose(source: ReflogSource): void
}

/** The dropdown that picks whose reflog shows. */
export function ReflogSourcePicker({
    branchNames,
    remoteBranchNames,
    source,
    onChoose
}: ReflogSourcePickerProps): React.JSX.Element {
    const head: ReflogSource = { kind: 'head' }
    const groups = [
        { label: 'Branches', sources: branchNames.map((name): ReflogSource => ({ kind: 'branch', name })) },
        {
            label: 'Remote branches',
            sources: remoteBranchNames.map((name): ReflogSource => ({ kind: 'remote', name }))
        }
    ].filter((group) => group.sources.length > 0)
    const sources = [head, ...groups.flatMap((group) => group.sources)]

    return (
        <Select.Root
            value={valueOf(source)}
            onValueChange={(value) => {
                const chosen = sources.find((candidate) => valueOf(candidate) === value)
                if (chosen !== undefined) onChoose(chosen)
            }}
        >
            <Select.Trigger
                className="button max-w-60 min-w-0 justify-between font-normal"
                aria-label="Reflog of"
            >
                <Select.Value className="min-w-0 truncate">{() => labelOf(source)}</Select.Value>
                <Select.Icon>
                    <ChevronDown className="size-4 flex-none text-ink-3" />
                </Select.Icon>
            </Select.Trigger>
            <Select.Portal>
                <SelectPositioner sideOffset={4} align="start">
                    <Select.Popup className="popover-card w-auto max-w-120 min-w-(--anchor-width) gap-0 p-1">
                        <Select.List className="min-h-0 overflow-y-auto">
                            <SourceItem source={head} />
                            {groups.map((group) => (
                                <Select.Group key={group.label}>
                                    <Select.GroupLabel className="menu-group-label">
                                        {group.label}
                                    </Select.GroupLabel>
                                    {group.sources.map((candidate) => (
                                        <SourceItem key={valueOf(candidate)} source={candidate} />
                                    ))}
                                </Select.Group>
                            ))}
                        </Select.List>
                    </Select.Popup>
                </SelectPositioner>
            </Select.Portal>
        </Select.Root>
    )
}

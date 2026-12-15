import { Select } from '@base-ui/react/select'
import { Check, ChevronDown, Unlink } from 'lucide-react'
import type { Branch } from '../../../shared/repository-types'
import { GLOSSARY } from '../glossary'
import { DismissButton } from './DismissButton'
import { Hint } from './Hint'

// Git allows no branch with this name, so it can stand for HEAD among the branch names.
const HEAD = 'HEAD'

interface ReflogBarProps {
    branches: Branch[]
    // null for HEAD's reflog.
    branchName: string | null
    lostOnly: boolean
    onChooseBranch(branchName: string | null): void
    onChooseLostOnly(lostOnly: boolean): void
    onClose(): void
}

export function ReflogBar({
    branches,
    branchName,
    lostOnly,
    onChooseBranch,
    onChooseLostOnly,
    onClose
}: ReflogBarProps): React.JSX.Element {
    const names = [HEAD, ...branches.map((branch) => branch.name)]

    return (
        <div className="flex flex-none flex-wrap items-center gap-2 border-b border-line p-3">
            <h2 className="font-semibold">
                <Hint entry={GLOSSARY.reflog}>Reflog</Hint>
            </h2>
            <Select.Root
                value={branchName ?? HEAD}
                onValueChange={(name) => name !== null && onChooseBranch(name === HEAD ? null : name)}
            >
                <Select.Trigger
                    className="button max-w-60 min-w-0 justify-between font-normal"
                    aria-label="Reflog of"
                >
                    <Select.Value className="min-w-0 truncate" />
                    <Select.Icon>
                        <ChevronDown className="size-4 flex-none text-ink-3" />
                    </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                    <Select.Positioner sideOffset={4}>
                        <Select.Popup className="popover-card w-auto max-w-120 min-w-(--anchor-width) gap-0 p-1">
                            <Select.List className="max-h-(--available-height) overflow-y-auto">
                                {names.map((name) => (
                                    <Select.Item key={name} value={name} className="menu-item pl-1.5">
                                        <span className="flex size-4 flex-none items-center">
                                            <Select.ItemIndicator>
                                                <Check className="size-4" />
                                            </Select.ItemIndicator>
                                        </span>
                                        <Select.ItemText className="min-w-0 wrap-anywhere">
                                            {name}
                                        </Select.ItemText>
                                    </Select.Item>
                                ))}
                            </Select.List>
                        </Select.Popup>
                    </Select.Positioner>
                </Select.Portal>
            </Select.Root>
            <div className="segmented" role="group" aria-label="Moves shown">
                <button type="button" aria-pressed={!lostOnly} onClick={() => onChooseLostOnly(false)}>
                    All
                </button>
                <button type="button" aria-pressed={lostOnly} onClick={() => onChooseLostOnly(true)}>
                    <Unlink className="mr-1.5 inline size-4 align-[-3px] text-lamp" aria-hidden="true" />
                    Lost commits
                </button>
            </div>
            <span className="min-w-0 flex-1" />
            <DismissButton label="Close reflog" onClick={onClose} />
        </div>
    )
}

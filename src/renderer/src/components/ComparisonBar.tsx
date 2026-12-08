import { ChevronDown, GitCompare } from 'lucide-react'
import type { BranchComparison, ComparisonSummary } from '../../../shared/branch-comparison'
import type { SwitchTarget } from '../../../shared/git-actions'
import {
    comparisonTabCount,
    comparisonTabLabel,
    comparisonTabPreview,
    type ComparisonTab
} from '../branch-comparison-tabs'
import { rebasePreview } from '../branch-join-previews'
import { isJoinDisabled, type BranchJoinMenu } from '../branch-join-menu'
import { switchPreview } from '../branch-previews'
import { CommandButton } from './CommandButton'
import { DismissButton } from './DismissButton'

interface ComparisonBarProps {
    comparison: BranchComparison
    comparedBranch: SwitchTarget
    summary: ComparisonSummary | null
    tabs: ComparisonTab[]
    selectedTab: ComparisonTab
    joinMenu: BranchJoinMenu
    isSwitching: boolean
    onSelectTab(tab: ComparisonTab): void
    // Opens the list of branches to compare with, under `button`.
    onPickBranch(button: HTMLElement): void
    onSwitch(target: SwitchTarget): void
    onClose(): void
}

export function ComparisonBar({
    comparison,
    comparedBranch,
    summary,
    tabs,
    selectedTab,
    joinMenu,
    isSwitching,
    onSelectTab,
    onPickBranch,
    onSwitch,
    onClose
}: ComparisonBarProps): React.JSX.Element {
    const { baseName, branchName } = comparison
    const isJoinGreyedOut = isJoinDisabled(joinMenu)

    return (
        <div className="flex flex-none flex-col gap-2 border-b border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
                <GitCompare className="size-4 flex-none text-ink-2" aria-hidden="true" />
                <span className="font-mono text-code">{baseName}</span>
                <span className="text-ink-2" aria-hidden="true">
                    ⇄
                </span>
                <button
                    className="button font-mono"
                    type="button"
                    aria-label={`Compared with ${branchName}. Pick another branch`}
                    onClick={(event) => onPickBranch(event.currentTarget)}
                >
                    {branchName}
                    <ChevronDown className="size-4 flex-none" aria-hidden="true" />
                </button>
                <span className="min-w-0 flex-1" />
                <button
                    className="button"
                    type="button"
                    disabled={isJoinGreyedOut}
                    onClick={() => joinMenu.onMerge(branchName)}
                >
                    Merge into {baseName}…
                </button>
                <CommandButton
                    className="button"
                    preview={rebasePreview(branchName, baseName)}
                    disabled={isJoinGreyedOut}
                    onClick={() => joinMenu.onRebase(branchName)}
                >
                    Rebase {baseName} onto {branchName}
                </CommandButton>
                <CommandButton
                    className="button"
                    preview={switchPreview(comparedBranch)}
                    disabled={isSwitching}
                    aria-label={`Switch to ${branchName}`}
                    onClick={() => onSwitch(comparedBranch)}
                >
                    Switch
                </CommandButton>
                <DismissButton label="Close comparison" onClick={onClose} />
            </div>
            <div className="segmented self-start" role="group" aria-label="Compared">
                {tabs.map((tab) => (
                    <CommandButton
                        key={tab}
                        preview={comparisonTabPreview(tab, comparison)}
                        aria-pressed={tab === selectedTab}
                        onClick={() => onSelectTab(tab)}
                    >
                        {comparisonTabLabel(tab, comparison)}
                        {summary !== null && ` · ${comparisonTabCount(tab, summary)}`}
                    </CommandButton>
                ))}
            </div>
        </div>
    )
}

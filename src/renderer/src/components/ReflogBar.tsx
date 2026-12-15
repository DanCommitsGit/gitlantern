import { Unlink } from 'lucide-react'
import type { ReflogSource } from '../../../shared/reflog-types'
import { GLOSSARY } from '../glossary'
import { DismissButton } from './DismissButton'
import { Hint } from './Hint'
import { ReflogSourcePicker } from './ReflogSourcePicker'

interface ReflogBarProps {
    branchNames: readonly string[]
    remoteBranchNames: readonly string[]
    source: ReflogSource
    lostOnly: boolean
    onChooseSource(source: ReflogSource): void
    onChooseLostOnly(lostOnly: boolean): void
    onClose(): void
}

export function ReflogBar({
    branchNames,
    remoteBranchNames,
    source,
    lostOnly,
    onChooseSource,
    onChooseLostOnly,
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

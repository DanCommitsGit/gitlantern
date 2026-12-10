import { DIFF_VIEW_MODES, type DiffViewMode } from '../../../shared/settings'
import { DIFF_VIEW_LABELS } from '../diff-view-mode'
import { TextTooltip } from './TextTooltip'

interface DiffViewButtonsProps {
    shownMode: DiffViewMode
    splitFits: boolean
    onChoose(mode: DiffViewMode): void
}

export function DiffViewButtons({ shownMode, splitFits, onChoose }: DiffViewButtonsProps): React.JSX.Element {
    return (
        <div className="segmented" role="group" aria-label="Diff view">
            {DIFF_VIEW_MODES.map((mode) => {
                const isBlocked = mode === 'split' && !splitFits
                const button = (
                    <button
                        key={mode}
                        type="button"
                        aria-pressed={mode === shownMode}
                        // aria-disabled rather than disabled, so hover and focus still show the reason.
                        aria-disabled={isBlocked}
                        onClick={() => !isBlocked && onChoose(mode)}
                    >
                        {DIFF_VIEW_LABELS[mode]}
                    </button>
                )
                return isBlocked ? (
                    <TextTooltip key={mode} text="Needs a wider window">
                        {button}
                    </TextTooltip>
                ) : (
                    button
                )
            })}
        </div>
    )
}

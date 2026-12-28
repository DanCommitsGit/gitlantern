import { KEEP_MERGES_EXPLANATION } from '../rebase-list-text'
import { TextTooltip } from './TextTooltip'

interface KeepMergesCheckboxProps {
    checked: boolean
    disabled: boolean
    onChange(checked: boolean): void
}

export function KeepMergesCheckbox({
    checked,
    disabled,
    onChange
}: KeepMergesCheckboxProps): React.JSX.Element {
    return (
        <TextTooltip text={KEEP_MERGES_EXPLANATION}>
            <label className="flex min-h-[1lh] flex-none items-center gap-2 text-ink-2">
                <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.checked)}
                />
                <span className="centered-text">Keep merge commits</span>
            </label>
        </TextTooltip>
    )
}

import { Autocomplete } from '@base-ui/react/autocomplete'
import { useId, useState, type ClipboardEvent } from 'react'
import { commandProblem } from '../../../shared/rebase-command'
import { ONE_LINE_TEXT } from '../run-command-text'
import { ComboboxPositioner } from './popup-positioners'

interface CommandFieldProps {
    value: string
    label: string
    // Where the label goes. 'hidden' keeps it for screen readers only.
    labelPlace?: 'above' | 'beside' | 'hidden'
    // Offered under the field.
    suggestions?: readonly string[]
    disabled?: boolean
    onChange(command: string): void
}

/** A field for one command, which refuses text of several lines. */
export function CommandField({
    value,
    label,
    labelPlace = 'above',
    suggestions = [],
    disabled,
    onChange
}: CommandFieldProps): React.JSX.Element {
    const fieldId = useId()
    const [wasRefused, setWasRefused] = useState(false)

    function change(command: string): void {
        setWasRefused(false)
        onChange(command)
    }

    // An input drops the line breaks of pasted text, which would join the lines into one command.
    function onPaste(event: ClipboardEvent<HTMLInputElement>): void {
        const pasted = event.clipboardData.getData('text').replace(/[\r\n]+$/, '')
        if (commandProblem(pasted) !== 'several-lines') return
        event.preventDefault()
        setWasRefused(true)
    }

    const inputProps = {
        id: fieldId,
        className: 'input font-mono',
        spellCheck: false,
        disabled,
        onPaste
    }

    return (
        <div
            className={`flex min-w-0 gap-1 ${labelPlace === 'beside' ? 'flex-1 items-center gap-2' : 'flex-col'}`}
        >
            <label
                className={labelPlace === 'hidden' ? 'sr-only' : 'flex-none text-label text-ink-2'}
                htmlFor={fieldId}
            >
                {label}
            </label>
            <div className="min-w-0 flex-1">
                {suggestions.length === 0 ? (
                    <input {...inputProps} value={value} onChange={(event) => change(event.target.value)} />
                ) : (
                    <Autocomplete.Root
                        items={suggestions}
                        value={value}
                        onValueChange={change}
                        openOnInputClick
                    >
                        <Autocomplete.Input {...inputProps} />
                        <Autocomplete.Portal>
                            <ComboboxPositioner sideOffset={4}>
                                <Autocomplete.Popup className="popover-card menu-popup w-(--anchor-width)">
                                    <Autocomplete.List>
                                        {(command: string) => (
                                            <Autocomplete.Item
                                                key={command}
                                                value={command}
                                                className="menu-item font-mono text-code"
                                            >
                                                <span className="centered-label">{command}</span>
                                            </Autocomplete.Item>
                                        )}
                                    </Autocomplete.List>
                                </Autocomplete.Popup>
                            </ComboboxPositioner>
                        </Autocomplete.Portal>
                    </Autocomplete.Root>
                )}
                {wasRefused && (
                    <span className="text-small text-danger" role="alert">
                        {ONE_LINE_TEXT}
                    </span>
                )}
            </div>
        </div>
    )
}

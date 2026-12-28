import { X } from 'lucide-react'
import { useEffect } from 'react'
import { formatDateTime } from '../date-text'
import { useAuthors } from '../use-authors'
import type { AddedCommitOption, CommitOptionsState } from '../use-commit-options'
import { PersonInput } from './PersonInput'

function RemoveButton({ label, onClick }: { label: string; onClick(): void }): React.JSX.Element {
    return (
        <button
            className="button button-quiet button-icon flex-none"
            type="button"
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={onClick}
        >
            <X className="size-4" />
        </button>
    )
}

function DateHint({ option }: { option: AddedCommitOption }): React.JSX.Element | null {
    if (option.value.trim() === '' || option.dateSeconds === undefined) return null
    return option.dateSeconds === null ? (
        <span className="pl-14 text-small text-danger">Not a date git understands</span>
    ) : (
        <span className="pl-14 text-small text-ink-3">{formatDateTime(option.dateSeconds * 1000)}</span>
    )
}

function optionInputId(key: number): string {
    return `commit-option-${key}`
}

// Options with a value get a row each; switches share a line of removable pills.
export function CommitOptionList({ state }: { state: CommitOptionsState }): React.JSX.Element | null {
    const people = useAuthors(state.added.some((option) => option.definition.person))
    useEffect(() => {
        if (state.lastAddedKey !== null) document.getElementById(optionInputId(state.lastAddedKey))?.focus()
    }, [state.lastAddedKey])

    if (state.added.length === 0) return null
    const valueOptions = state.added.filter((option) => option.definition.takesValue)
    const switchOptions = state.added.filter((option) => !option.definition.takesValue)

    return (
        <div className="flex flex-col gap-1 border-t border-line pt-2">
            {valueOptions.map((option) => {
                const inputId = optionInputId(option.key)
                return (
                    <div key={option.key} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <label
                                className="min-w-12 flex-none text-label whitespace-nowrap text-ink-2"
                                htmlFor={inputId}
                            >
                                {option.definition.label}
                            </label>
                            {option.definition.person ? (
                                <PersonInput
                                    id={inputId}
                                    value={option.value}
                                    placeholder={option.definition.placeholder}
                                    people={people}
                                    onChange={(value) => state.setValue(option.key, value)}
                                />
                            ) : (
                                <input
                                    className="input"
                                    id={inputId}
                                    value={option.value}
                                    placeholder={option.definition.placeholder}
                                    onChange={(event) => state.setValue(option.key, event.target.value)}
                                />
                            )}
                            <RemoveButton
                                label={option.definition.label}
                                onClick={() => state.remove(option.key)}
                            />
                        </div>
                        {option.definition.date && <DateHint option={option} />}
                    </div>
                )
            })}
            {switchOptions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {switchOptions.map((option) => (
                        <span key={option.key} className="pill gap-1 bg-sunken pr-0.5 text-ink-2">
                            <span className="centered-label">{option.definition.label}</span>
                            <button
                                className="button button-quiet min-h-4 w-4 p-0"
                                type="button"
                                aria-label={`Remove ${option.definition.label.toLowerCase()}`}
                                onClick={() => state.remove(option.key)}
                            >
                                <X className="size-3" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    )
}

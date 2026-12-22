import { ChevronDown, ChevronRight, Shield } from 'lucide-react'
import { useState } from 'react'
import { countOf } from '../../../shared/count-text'
import type { PendingLine } from './pending-changes'
import { PendingChangesList } from './PendingChangesList'

interface PendingChangesBarProps {
    lines: readonly PendingLine[]
    documentedNames: readonly string[]
    /** True while the System tab is shown. */
    isOnSystemTab: boolean
    isSaving: boolean
    message: string | null
    onDiscard(): void
    onSave(): void
}

/** The unsaved changes to system settings, with the buttons to save or discard them. Without any, it shows only the message. */
export function PendingChangesBar({
    lines,
    documentedNames,
    isOnSystemTab,
    isSaving,
    message,
    onDiscard,
    onSave
}: PendingChangesBarProps): React.JSX.Element {
    const [isOpen, setIsOpen] = useState(true)
    const Chevron = isOpen ? ChevronDown : ChevronRight
    return (
        <section
            className="flex flex-none flex-col gap-2 border-t border-line bg-sunken px-6 py-3"
            aria-label="Unsaved changes"
        >
            {lines.length > 0 && (
                <div className="flex items-center gap-2">
                    <button
                        className="flex min-w-0 cursor-pointer items-center gap-1 font-medium"
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setIsOpen(!isOpen)}
                    >
                        <Chevron className="size-4 flex-none" />
                        <span className="centered-label">
                            {countOf(lines.length, 'unsaved change')}
                            {!isOnSystemTab && ' in System'}
                        </span>
                    </button>
                    <span className="min-w-0 flex-1" />
                    <button
                        className="button flex-none"
                        type="button"
                        disabled={isSaving}
                        onClick={onDiscard}
                    >
                        Discard
                    </button>
                    <button
                        className="button button-primary flex-none"
                        type="button"
                        disabled={isSaving}
                        onClick={onSave}
                    >
                        <Shield className="size-4 flex-none" />
                        <span className="centered-label">{isSaving ? 'Waiting for approval…' : 'Save'}</span>
                    </button>
                </div>
            )}
            {message !== null && (
                <p className="text-small wrap-anywhere" role="status">
                    {message}
                </p>
            )}
            {isOpen && lines.length > 0 && (
                <PendingChangesList lines={lines} documentedNames={documentedNames} />
            )}
        </section>
    )
}

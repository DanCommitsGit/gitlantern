import { Popover } from '@base-ui/react/popover'
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { formatCommand, stashAction } from '../../../shared/git-actions'
import { pushStashPreview } from '../stash-previews'
import { CommandButton } from './CommandButton'

interface NewStashPopoverProps {
    canStash: boolean
    isRunning: boolean
    onStash(message: string, includeUntracked: boolean): void
}

export function NewStashPopover({ canStash, isRunning, onStash }: NewStashPopoverProps): React.JSX.Element {
    const [isOpen, setIsOpen] = useState(false)
    const [message, setMessage] = useState('')
    const [includeUntracked, setIncludeUntracked] = useState(false)
    const trimmedMessage = message.trim()

    function open(shouldOpen: boolean): void {
        setIsOpen(shouldOpen)
        if (shouldOpen) {
            setMessage('')
            setIncludeUntracked(false)
        }
    }

    function stash(event: FormEvent): void {
        event.preventDefault()
        setIsOpen(false)
        onStash(trimmedMessage, includeUntracked)
    }

    return (
        <Popover.Root open={isOpen} onOpenChange={open}>
            <Popover.Trigger
                className="button button-quiet min-h-6 px-1.5"
                aria-label="New stash"
                disabled={!canStash || isRunning}
            >
                <Plus className="size-4" aria-hidden="true" />
                <span className="centered-label">New</span>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Positioner sideOffset={6} align="start">
                    <Popover.Popup className="popover-card w-96" initialFocus>
                        <form className="flex flex-col gap-2.5" onSubmit={stash}>
                            <input
                                className="input"
                                aria-label="Message"
                                placeholder="Message (optional)"
                                value={message}
                                onChange={(event) => setMessage(event.target.value)}
                            />
                            <label className="flex items-center gap-2 text-ink-2">
                                <input
                                    type="checkbox"
                                    checked={includeUntracked}
                                    onChange={(event) => setIncludeUntracked(event.target.checked)}
                                />
                                Include untracked files
                            </label>
                            <span className="command-box">
                                {formatCommand(stashAction(trimmedMessage, includeUntracked).typedArguments)}
                            </span>
                            <div className="flex justify-end">
                                <CommandButton
                                    className="button button-primary"
                                    type="submit"
                                    preview={pushStashPreview(trimmedMessage, includeUntracked)}
                                >
                                    Stash
                                </CommandButton>
                            </div>
                        </form>
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    )
}

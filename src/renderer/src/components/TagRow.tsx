import { ArrowUp, Trash2 } from 'lucide-react'
import type { Tag } from '../../../shared/repository-types'
import { pushTagPreview } from '../tag-previews'
import { CommandButton } from './CommandButton'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { TextTooltip } from './TextTooltip'

interface TagRowProps {
    tag: Tag
    // Where Push tag sends the tag, or null when the repository has no remote.
    remote: string | null
    isRunning: boolean
    onShowCommit(): void
    onPush(): void
    onDelete(): void
}

export function TagRow({
    tag,
    remote,
    isRunning,
    onShowCommit,
    onPush,
    onDelete
}: TagRowProps): React.JSX.Element {
    const canPush = remote !== null && tag.isOnRemote === false
    const menuItems: PopupMenuItem[] = [
        ...(remote === null
            ? []
            : [
                  {
                      label: 'Push tag',
                      icon: ArrowUp,
                      preview: pushTagPreview(remote, tag.name),
                      disabled: isRunning,
                      onSelect: onPush
                  }
              ]),
        { label: 'Delete tag…', icon: Trash2, preview: null, disabled: isRunning, onSelect: onDelete }
    ]
    const nameButton = (
        <button className="min-w-0 cursor-pointer truncate text-left" type="button" onClick={onShowCommit}>
            {tag.name}
        </button>
    )

    return (
        <ContextMenu items={menuItems}>
            <div className="group flex min-h-7 items-center gap-2 py-0.5 pr-3 pl-8.5 whitespace-nowrap">
                {tag.subject === '' ? nameButton : <TextTooltip text={tag.subject}>{nameButton}</TextTooltip>}
                {canPush && (
                    // Hidden until the row is hovered or the button has keyboard focus, so Tab still reaches it.
                    <CommandButton
                        className="button button-quiet min-h-6 flex-none px-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        preview={pushTagPreview(remote, tag.name)}
                        disabled={isRunning}
                        aria-label={`Push ${tag.name}`}
                        onClick={onPush}
                    >
                        Push
                    </CommandButton>
                )}
                <span className="flex-1" />
                {canPush && (
                    <TextTooltip text={`Not on ${remote} yet`}>
                        <span className="cursor-help font-mono text-small text-ink-2" tabIndex={0}>
                            <span aria-hidden="true">↑</span>
                            <span className="sr-only">Not on {remote} yet</span>
                        </span>
                    </TextTooltip>
                )}
            </div>
        </ContextMenu>
    )
}

import type { ReactNode } from 'react'

interface FileListHeaderProps {
    label: ReactNode
    countText: string
    className?: string
    // The list's buttons, which move to a second row when they don't fit beside the label and count.
    children: ReactNode
}

export function FileListHeader({
    label,
    countText,
    className = '',
    children
}: FileListHeaderProps): React.JSX.Element {
    return (
        <div className={`pane-head flex-wrap gap-y-0 py-0.5 ${className}`}>
            <span className="flex min-h-7 grow items-center gap-2 whitespace-nowrap">
                <span className="grow">{label}</span>
                <span className="text-small text-ink-3">{countText}</span>
            </span>
            <span className="ml-auto flex flex-wrap justify-end gap-x-2 empty:hidden">{children}</span>
        </div>
    )
}

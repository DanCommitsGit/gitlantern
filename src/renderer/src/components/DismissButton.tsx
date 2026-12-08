import { X } from 'lucide-react'

export function DismissButton({
    label = 'Dismiss',
    onClick
}: {
    label?: string
    onClick(): void
}): React.JSX.Element {
    return (
        <button
            className="button button-quiet button-icon flex-none"
            type="button"
            aria-label={label}
            onClick={onClick}
        >
            <X className="size-4" />
        </button>
    )
}

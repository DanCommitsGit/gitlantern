import { X } from 'lucide-react'

export function DismissButton({
    label = 'Dismiss',
    disabled,
    onClick
}: {
    label?: string
    disabled?: boolean
    onClick(): void
}): React.JSX.Element {
    return (
        <button
            className="button button-quiet button-icon flex-none"
            type="button"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
        >
            <X className="size-4" />
        </button>
    )
}

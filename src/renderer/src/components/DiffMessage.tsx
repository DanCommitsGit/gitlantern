import type { LucideIcon } from 'lucide-react'

export function DiffMessage({
    icon: Icon,
    title,
    message,
    details,
    children
}: {
    icon?: LucideIcon
    title: string
    message?: string
    details?: string
    children?: React.ReactNode
}): React.JSX.Element {
    return (
        <div className="message-pane">
            <section className="panel message-card">
                {Icon && <Icon className="size-8" aria-hidden="true" />}
                <h2 className="text-head">{title}</h2>
                {message && <p className="text-small text-ink-2">{message}</p>}
                {details && <div className="output">{details}</div>}
                {children}
            </section>
        </div>
    )
}

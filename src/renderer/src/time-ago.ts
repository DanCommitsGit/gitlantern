export function formatDateAgo(timestamp: number, now: number): string {
    const minutes = Math.floor((now - timestamp) / 60_000)
    const hours = Math.floor(minutes / 60)
    const days = Math.floor(hours / 24)
    if (minutes < 1) return 'just now'
    if (hours < 1) return `${minutes} min ago`
    if (days < 1) return `${hours} hr ago`
    if (days === 1) return 'Yesterday'
    if (days < 7) return `${days} days ago`

    const date = new Date(timestamp)
    const isThisYear = date.getFullYear() === new Date(now).getFullYear()
    return date.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        ...(isThisYear ? {} : { year: 'numeric' })
    })
}

export function formatTimeAgo(timestamp: number, now: number): string {
    const minutes = Math.floor((now - timestamp) / 60_000)
    if (minutes < 1) return 'just now'
    if (minutes < 60) return `${minutes} min ago`
    return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

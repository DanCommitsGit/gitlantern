function twoDigits(value: number): string {
    return String(value).padStart(2, '0')
}

// Such as "Sun 30 Nov 2026, 17:00" in the user's locale.
export function formatDateTime(unixSeconds: number): string {
    return new Date(unixSeconds * 1000).toLocaleString([], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })
}

// Such as "2026-11-30T17:00:00+01:00", in local time with its offset.
export function isoDateWithOffset(unixSeconds: number): string {
    const date = new Date(unixSeconds * 1000)
    const offsetMinutes = -date.getTimezoneOffset()
    const sign = offsetMinutes < 0 ? '-' : '+'
    const offset = `${sign}${twoDigits(Math.floor(Math.abs(offsetMinutes) / 60))}:${twoDigits(Math.abs(offsetMinutes) % 60)}`
    return (
        `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}` +
        `T${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}:${twoDigits(date.getSeconds())}${offset}`
    )
}

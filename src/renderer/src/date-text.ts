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

// The author date as formatDateTime writes it, or both dates on two lines, "Authored …" and "Committed …", when
// they show different times, as after a rebase or amend. Both dates are ISO 8601.
export function commitDateText(authorDate: string, committerDate: string): string {
    const authored = formatDateTime(Date.parse(authorDate) / 1000)
    const committed = formatDateTime(Date.parse(committerDate) / 1000)
    return committed === authored ? authored : `Authored ${authored}\nCommitted ${committed}`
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

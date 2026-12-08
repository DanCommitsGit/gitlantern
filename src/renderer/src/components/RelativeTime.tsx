import { formatDateTime } from '../date-text'
import { formatDateAgo } from '../time-ago'
import { TextTooltip } from './TextTooltip'

interface RelativeTimeProps {
    // Milliseconds since 1970.
    timestamp: number
    now: number
    // The tooltip text, when it should say more than the date and time.
    exactText?: string
    className?: string
}

/**
 * How long ago `timestamp` was, such as "3 days ago", with the date and time on hover. The text can't take focus, so
 * the tooltip opens on hover only.
 */
export function RelativeTime({ timestamp, now, exactText, className }: RelativeTimeProps): React.JSX.Element {
    return (
        <TextTooltip text={exactText ?? formatDateTime(timestamp / 1000)}>
            <span className={className}>{formatDateAgo(timestamp, now)}</span>
        </TextTooltip>
    )
}

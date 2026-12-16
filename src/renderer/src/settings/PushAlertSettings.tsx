import { useId, useState } from 'react'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { HighlightedText } from '../search/SearchHighlight'
import { SegmentedChoice } from './SegmentedChoice'
import { SETTING_TEXT } from './setting-text'

function AlertChoice({
    settingKey,
    label
}: {
    settingKey: 'pushSuccessAlert' | 'pushFailureAlert'
    label: string
}): React.JSX.Element {
    const labelId = useId()
    return (
        <div className="flex items-center gap-4">
            <span className="min-w-0 flex-1 text-ink-2" id={labelId}>
                <HighlightedText text={label} />
            </span>
            <SegmentedChoice settingKey={settingKey} labelId={labelId} />
        </div>
    )
}

function TestNotification(): React.JSX.Element {
    const [result, setResult] = useState<'untested' | 'sent' | 'failed'>('untested')

    function show(): void {
        window.api.showTestNotification().then(
            (shown) => setResult(shown ? 'sent' : 'failed'),
            () => setResult('failed')
        )
    }

    function openSettings(): void {
        window.api
            .openNotificationSettings()
            .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }

    const problem = result === 'failed' ? "Couldn't show a notification." : "Didn't see one?"
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button className="button" type="button" onClick={show}>
                Test notification
            </button>
            <span className="text-small text-ink-2" role="status">
                {result !== 'untested' &&
                    (window.api.platform === 'win32' ? (
                        <>
                            {problem}{' '}
                            <button
                                className="cursor-pointer text-ink underline underline-offset-2"
                                type="button"
                                onClick={openSettings}
                            >
                                Open notification settings
                            </button>
                        </>
                    ) : (
                        `${problem} Check your system's notification settings.`
                    ))}
            </span>
        </div>
    )
}

/** What happens when a push ends after its window was closed, for a push that worked and one that failed. */
export function PushAlertSettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <AlertChoice settingKey="pushSuccessAlert" label="If the push succeeds" />
            <AlertChoice settingKey="pushFailureAlert" label={SETTING_TEXT.pushFailureAlert.label} />
            <TestNotification />
        </div>
    )
}

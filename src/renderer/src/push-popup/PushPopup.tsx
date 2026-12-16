import { CircleAlert, CircleCheck, Folder } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { PushPopupContent } from '../../../shared/push-outcome'
import { AppName } from '../components/AppName'
import { useCloseAfter } from './use-close-after'

const SUCCESS_CLOSES_AFTER_MILLISECONDS = 5_000

function PopupCard({ content }: { content: PushPopupContent }): React.JSX.Element {
    const card = useRef<HTMLDivElement>(null)
    const failed = content.failure !== null
    const pauseHandlers = useCloseAfter(
        failed ? null : SUCCESS_CLOSES_AFTER_MILLISECONDS,
        () => void window.api.closePushPopup()
    )

    useEffect(() => {
        const element = card.current
        if (element === null) return
        // The window is as tall as the card, which changes when the fonts load.
        const observer = new ResizeObserver(() => void window.api.fitPushPopup(element.offsetHeight))
        observer.observe(element, { box: 'border-box' })
        return () => observer.disconnect()
    }, [])

    const Icon = failed ? CircleAlert : CircleCheck

    return (
        <div
            ref={card}
            className="border border-line-strong bg-raised text-ink"
            role={failed ? 'alert' : 'status'}
            {...pauseHandlers}
        >
            <header className="border-b border-line px-3.5 py-2 text-small text-ink-2">
                <AppName />
            </header>
            <div className="flex flex-col gap-3 p-3.5">
                <div className="flex flex-col gap-1">
                    <h1 className="flex gap-2 font-semibold wrap-anywhere">
                        <Icon
                            className={`mt-0.5 size-4 flex-none ${failed ? 'text-danger' : 'text-ok'}`}
                            aria-hidden="true"
                        />
                        <span className="max-h-24 min-w-0 overflow-auto">{content.title}</span>
                    </h1>
                    <p className="flex gap-2 wrap-anywhere text-ink-2">
                        <Folder className="mt-0.5 size-4 flex-none" aria-hidden="true" />
                        <span className="min-w-0">{content.repositoryName}</span>
                    </p>
                </div>
                {content.failure !== null && (
                    <pre className="max-h-40 overflow-auto rounded-md bg-sunken p-2 font-mono text-code wrap-anywhere whitespace-pre-wrap select-text">
                        {content.failure}
                    </pre>
                )}
                <div className="flex justify-end gap-2">
                    <button className="button" type="button" onClick={() => void window.api.closePushPopup()}>
                        Dismiss
                    </button>
                    <button
                        className="button button-primary"
                        type="button"
                        onClick={() => void window.api.openFromPushPopup()}
                    >
                        Open GitLantern
                    </button>
                </div>
            </div>
        </div>
    )
}

/** The whole page of a push popup window. */
export function PushPopup(): React.JSX.Element | null {
    const [content, setContent] = useState<PushPopupContent | null>(null)

    useEffect(() => {
        void window.api.readPushPopup().then(setContent)
    }, [])

    return content === null ? null : <PopupCard content={content} />
}

import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useState } from 'react'
import type { OpenSourceNotice } from '../../../shared/open-source-notices'
import { useUpdateStatus } from '../updates/use-update-status'

function NoticeEntry({ notice }: { notice: OpenSourceNotice }): React.JSX.Element {
    return (
        <details className="border-b border-line py-2 last:border-b-0">
            <summary className="flex cursor-pointer items-baseline gap-2">
                <span className="min-w-0 flex-1 font-medium">
                    {notice.name}
                    {notice.version !== null && <span className="ml-1.5 text-ink-2">{notice.version}</span>}
                </span>
                <span className="text-small text-ink-2">{notice.license ?? 'No license named'}</span>
            </summary>
            <pre className="mt-2 font-mono text-small whitespace-pre-wrap text-ink-2">
                {notice.text ?? 'This package includes no license text.'}
            </pre>
        </details>
    )
}

export function AboutSettings(): React.JSX.Element {
    const status = useUpdateStatus()
    const [notices, setNotices] = useState<OpenSourceNotice[] | null>(null)
    const [failed, setFailed] = useState(false)

    function loadNotices(open: boolean): void {
        if (!open || notices !== null) return
        setFailed(false)
        window.api.readOpenSourceNotices().then(setNotices, (error: unknown) => {
            console.error('Reading the open source notices failed', error)
            setFailed(true)
        })
    }

    return (
        <div className="panel flex items-center gap-2 px-3.5 py-3">
            <span className="min-w-0 flex-1 font-medium">GitLantern {status?.currentVersion}</span>
            <Dialog.Root onOpenChange={loadNotices}>
                <Dialog.Trigger className="button">Open source notices</Dialog.Trigger>
                <Dialog.Portal>
                    <Dialog.Backdrop className="dialog-backdrop" />
                    <Dialog.Popup className="dialog h-[min(560px,calc(100vh-96px))] w-[min(640px,calc(100vw-48px))]">
                        <div className="flex items-center gap-2">
                            <Dialog.Title className="min-w-0 flex-1 text-title">
                                Open source notices
                            </Dialog.Title>
                            <Dialog.Close
                                className="button button-quiet button-icon"
                                aria-label="Close notices"
                            >
                                <X className="size-4 flex-none" />
                            </Dialog.Close>
                        </div>
                        <div className="min-h-0 flex-1 overflow-auto pr-4">
                            {failed && <p className="text-ink-2">Couldn&apos;t load the notices.</p>}
                            {notices?.map((notice) => (
                                <NoticeEntry key={`${notice.name}@${notice.version}`} notice={notice} />
                            ))}
                        </div>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
        </div>
    )
}

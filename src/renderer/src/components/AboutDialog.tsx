import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useState } from 'react'
import { aboutLines, type AboutDetails } from '../../../shared/about-details'
import { REPOSITORY_URL } from '../../../shared/project-links'
import { copyText } from '../clipboard'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { OpenSourceNoticesButton } from '../settings/OpenSourceNotices'
import { useMenuCommand } from '../use-menu-command'

/** About GitLantern, opened from the menu. */
export function AboutDialog(): React.JSX.Element {
    const [details, setDetails] = useState<AboutDetails | null>(null)

    useMenuCommand('about', () => {
        window.api
            .readAboutDetails()
            .then(setDetails, (error: unknown) => raiseNotification('error', errorMessage(error)))
    })

    const lines = details === null ? [] : aboutLines(details)

    return (
        <Dialog.Root open={details !== null} onOpenChange={(open) => !open && setDetails(null)}>
            <Dialog.Portal>
                <Dialog.Backdrop className="dialog-backdrop" />
                <Dialog.Popup className="dialog w-[min(420px,calc(100vw-48px))]">
                    <div className="flex items-center gap-2">
                        <Dialog.Title className="min-w-0 flex-1 text-title">GitLantern</Dialog.Title>
                        <Dialog.Close className="button button-quiet button-icon" aria-label="Close">
                            <X className="size-4 flex-none" />
                        </Dialog.Close>
                    </div>
                    <Dialog.Description render={<div />} className="text-ink-2 select-text">
                        {lines.map((line) => (
                            <p key={line}>{line}</p>
                        ))}
                    </Dialog.Description>
                    <div className="flex flex-wrap gap-2">
                        <button
                            className="button"
                            type="button"
                            onClick={() =>
                                copyText(['GitLantern', ...lines].join('\n'), 'the version details')
                            }
                        >
                            Copy
                        </button>
                        <button className="button" type="button" onClick={() => window.open(REPOSITORY_URL)}>
                            GitHub
                        </button>
                        <OpenSourceNoticesButton className="button" />
                    </div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    )
}

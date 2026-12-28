import { useId } from 'react'

interface RemoteUrlRuleWebPageProps {
    webPage: string
    onChange(webPage: string): void
}

export function RemoteUrlRuleWebPage({ webPage, onChange }: RemoteUrlRuleWebPageProps): React.JSX.Element {
    const fieldId = useId()
    const isAddress = webPage === '' || /^https?:\/\//i.test(webPage)
    return (
        <div className="flex flex-col gap-1">
            <label className="text-label text-ink-2" htmlFor={fieldId}>
                Web page
            </label>
            <input
                className="input font-mono"
                id={fieldId}
                value={webPage}
                placeholder="https://git.example.com/{owner}/{repo}"
                spellCheck={false}
                aria-describedby={`${fieldId}-help`}
                onChange={(event) => onChange(event.target.value)}
            />
            <p className="text-small text-ink-2" id={`${fieldId}-help`}>
                Only needed when GitLantern opens the wrong web page.
            </p>
            {!isAddress && (
                <p className="text-small text-danger" aria-live="polite">
                    Start the web page with http:// or https://.
                </p>
            )}
        </div>
    )
}

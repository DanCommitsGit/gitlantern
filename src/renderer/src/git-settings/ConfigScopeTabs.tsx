import { useState } from 'react'
import type { ConfigFileScope } from '../../../shared/git-config'
import { TextTooltip } from '../components/TextTooltip'
import { errorMessage } from '../error-message'
import { SCOPE_TABS } from './config-text'
import { ConfigError } from './ConfigError'

interface ConfigScopeTabsProps {
    /** The tabs to show, such as without Local when no repository is open. */
    scopes: readonly ConfigFileScope[]
    current: ConfigFileScope
    /** The file the current tab changes, or null when git doesn't say. */
    file: string | null
    /** True for the System tab when the only system settings are the ones that come with GitLantern. */
    isReadOnly: boolean
    needsAdministrator: boolean
    onChoose(scope: ConfigFileScope): void
}

function FilePathLine({ scope, file }: { scope: ConfigFileScope; file: string | null }): React.JSX.Element {
    const [error, setError] = useState<string | null>(null)
    return (
        <>
            <div className="flex items-center gap-2">
                <p className="min-w-0 font-mono text-small break-all text-ink-3">{file ?? 'No file'}</p>
                {file !== null && (
                    <button
                        className="button flex-none"
                        type="button"
                        onClick={() => {
                            setError(null)
                            window.api
                                .openGitConfigFile(scope)
                                .catch((failure) => setError(errorMessage(failure)))
                        }}
                    >
                        Open file
                    </button>
                )}
            </div>
            <ConfigError message={error} />
        </>
    )
}

/** The config files to edit, with the path of the file the selected tab edits. */
export function ConfigScopeTabs({
    scopes,
    current,
    file,
    isReadOnly,
    needsAdministrator,
    onChoose
}: ConfigScopeTabsProps): React.JSX.Element {
    return (
        <div className="flex flex-none flex-col gap-1.5 px-6 pt-2 pb-3">
            <div className="segmented self-start" role="group" aria-label="Config file">
                {SCOPE_TABS.filter(({ scope }) => scopes.includes(scope)).map(
                    ({ scope, label, explanation }) => (
                        <TextTooltip key={scope} text={explanation}>
                            <button
                                type="button"
                                aria-pressed={scope === current}
                                onClick={() => onChoose(scope)}
                            >
                                {label}
                            </button>
                        </TextTooltip>
                    )
                )}
            </div>
            {isReadOnly ? (
                <div className="flex items-center gap-2">
                    <p className="min-w-0 text-small text-ink-2">
                        These settings come with GitLantern and are replaced when it updates.
                    </p>
                    <button className="button flex-none" type="button" onClick={() => onChoose('global')}>
                        Open Global
                    </button>
                </div>
            ) : (
                <>
                    <FilePathLine key={current} scope={current} file={file} />
                    {current === 'system' && (
                        <p className="text-small text-ink-2">
                            For everyone on this computer.
                            {needsAdministrator && " Saving needs an administrator's approval."}
                        </p>
                    )}
                </>
            )}
        </div>
    )
}

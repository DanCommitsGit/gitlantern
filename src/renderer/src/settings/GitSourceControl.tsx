import { useState } from 'react'
import type { GitCheck } from '../../../shared/gitlantern-api'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { SelectChoice } from './SelectChoice'
import { useSettings } from './settings-context'

type InstalledGitProblem = Exclude<GitCheck, { state: 'ok' }>

export function GitSourceControl({ labelId }: { labelId: string }): React.JSX.Element {
    const { saveSetting } = useSettings()
    const [problem, setProblem] = useState<InstalledGitProblem | null>(null)

    // The installed git is only switched to once it is found and new enough.
    function switchToInstalledGit(request: Promise<GitCheck | null>): void {
        void request.then(
            (check) => {
                if (check === null) return
                if (check.state !== 'ok') {
                    setProblem(check)
                    return
                }
                setProblem(null)
                saveSetting('gitSource', 'installed')
            },
            (error: unknown) => raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.gitCheck)
        )
    }

    function choose(value: string): void {
        if (value === 'installed') {
            switchToInstalledGit(window.api.checkInstalledGit())
            return
        }
        setProblem(null)
        saveSetting('gitSource', 'included')
    }

    return (
        <div className="flex max-w-80 flex-col items-end gap-2">
            <SelectChoice settingKey="gitSource" labelId={labelId} onChoose={choose} />
            {problem !== null && (
                <div className="flex items-center gap-2 text-small text-ink-2" role="status">
                    <span className="min-w-0 flex-1">
                        {problem.state === 'missing'
                            ? 'No installed git found.'
                            : `The installed git is ${problem.version}. GitLantern needs 2.38 or newer.`}
                    </span>
                    <button
                        className="button"
                        type="button"
                        onClick={() => switchToInstalledGit(window.api.chooseGitLocation())}
                    >
                        Choose where git is
                    </button>
                </div>
            )}
        </div>
    )
}

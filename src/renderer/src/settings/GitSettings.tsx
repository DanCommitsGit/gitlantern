import { useState } from 'react'
import type { GitCheck } from '../../../shared/gitlantern-api'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'
import { ChoiceSetting } from './ChoiceSetting'
import { useSettings } from './settings-context'

type InstalledGitProblem = Exclude<GitCheck, { state: 'ok' }>

export function GitSettings(): React.JSX.Element {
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
        <ChoiceSetting settingKey="gitSource" onChoose={choose}>
            {problem !== null && (
                <div className="mt-2.5 flex items-center gap-2 text-small text-ink-2" role="status">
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
                        Choose its location
                    </button>
                </div>
            )}
        </ChoiceSetting>
    )
}

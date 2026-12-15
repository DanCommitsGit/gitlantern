import { Tooltip } from '@base-ui/react/tooltip'
import { useCallback, useEffect, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { GitCheck, OpenedRepository, OpenResult } from '../../shared/gitlantern-api'
import { errorMessage } from './error-message'
import { foldersToOpen, MAX_DROPPED_FOLDERS } from './dropped-folders'
import { FolderDropOverlay } from './components/FolderDropOverlay'
import { GitProblemScreen } from './components/GitProblemScreen'
import { NotificationBanner } from './components/NotificationBanner'
import { RepositoryWindow } from './components/RepositoryWindow'
import { TitleBar } from './components/TitleBar'
import { TrustDialog } from './components/TrustDialog'
import { WelcomeScreen } from './components/WelcomeScreen'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useFileDrop } from './use-file-drop'

type NeedsTrust = Extract<OpenResult, { kind: 'needs-trust' }>
type OpenProblem = Extract<OpenResult, { kind: 'not-a-repository' | 'folder-not-found' | 'failed' }>

// Runs once per window load. In development Strict Mode runs the effect below twice, and the second run
// would show the welcome screen while the first is still opening the repository.
let hasStarted = false

function App(): React.JSX.Element {
    const [gitCheck, setGitCheck] = useState<GitCheck | null>(null)
    const [repository, setRepository] = useState<OpenedRepository | null>(null)
    const [trustRequest, setTrustRequest] = useState<NeedsTrust | null>(null)
    const [openProblem, setOpenProblem] = useState<OpenProblem | null>(null)
    const [records, setRecords] = useState<CommandRecord[]>([])

    const addRecord = useCallback((record: CommandRecord) => {
        setRecords((previous) => [record, ...previous])
    }, [])

    const applyGitCheck = useCallback((request: Promise<GitCheck | null>) => {
        void request.then(
            (check) => {
                if (check !== null) setGitCheck(check)
                resolveNotifications(NOTIFICATION_SOURCES.gitCheck)
            },
            (error: unknown) => raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.gitCheck)
        )
    }, [])

    // `record` is the command that made the repository, such as git init or git clone.
    const applyOpenResult = useCallback((result: OpenResult, record: CommandRecord | null = null): void => {
        // Another window came forward, and this one keeps what it shows.
        if (result.kind === 'shown-in-other-window') return
        setTrustRequest(result.kind === 'needs-trust' ? result : null)
        setOpenProblem(
            result.kind === 'not-a-repository' ||
                result.kind === 'folder-not-found' ||
                result.kind === 'failed'
                ? result
                : null
        )
        setRepository(result.kind === 'opened' ? result.repository : null)
        // Each repository starts with its own command history.
        setRecords(record === null ? [] : [record])
    }, [])

    const showOpenFailure = useCallback(
        (error: unknown): void => applyOpenResult({ kind: 'failed', message: errorMessage(error) }),
        [applyOpenResult]
    )

    async function open(request: Promise<OpenResult>): Promise<void> {
        try {
            applyOpenResult(await request)
        } catch (error) {
            showOpenFailure(error)
        }
    }

    useEffect(() => window.api.onGitCheck(setGitCheck), [])

    // The taskbar and window switcher show this title, which tells windows apart.
    useEffect(() => {
        document.title = repository === null ? 'GitLantern' : `${repository.name} – GitLantern`
    }, [repository])

    useEffect(() => {
        if (hasStarted) return
        hasStarted = true

        // The welcome screen waits for the startup repository, so it doesn't flash before it.
        async function start(): Promise<void> {
            try {
                const check = await window.api.checkGit()
                if (check.state === 'ok') {
                    try {
                        const startupResult = await window.api.openStartupRepository()
                        if (startupResult !== null) applyOpenResult(startupResult)
                    } catch (error) {
                        showOpenFailure(error)
                    }
                }
                setGitCheck(check)
                resolveNotifications(NOTIFICATION_SOURCES.gitCheck)
            } catch (error) {
                raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.gitCheck)
            }
        }
        void start()
    }, [applyOpenResult, showOpenFailure])

    async function createInFolder(folder: string): Promise<void> {
        try {
            const { result, record } = await window.api.createRepository(folder)
            applyOpenResult(result, record)
        } catch (error) {
            showOpenFailure(error)
        }
    }

    // With a repository open, every dropped folder opens in a new window, so this window keeps its repository.
    function openDroppedFolders(paths: string[]): void {
        const { folders, isTruncated } = foldersToOpen(paths)
        if (isTruncated)
            raiseNotification('warning', `Only the first ${MAX_DROPPED_FOLDERS} folders were opened`)
        const [firstFolder, ...otherFolders] = folders
        const foldersForNewWindows = repository === null ? otherFolders : folders
        if (repository === null && firstFolder !== undefined)
            void open(window.api.openRepository(firstFolder))
        for (const folder of foldersForNewWindows) {
            window.api
                .openRepositoryInNewWindow(folder)
                .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
        }
    }

    const isDraggingFiles = useFileDrop(repository !== null || gitCheck?.state === 'ok', openDroppedFolders)

    function closeRepository(): void {
        void window.api.closeRepository()
        setRepository(null)
        setOpenProblem(null)
        setRecords([])
    }

    if (repository !== null) {
        return (
            <Tooltip.Provider>
                <RepositoryWindow
                    key={repository.path}
                    repository={repository}
                    records={records}
                    onRecord={addRecord}
                    onClose={closeRepository}
                    onOpen={(folder) => void open(window.api.openRepository(folder))}
                    onCreate={(folder) => void createInFolder(folder)}
                    onCloned={applyOpenResult}
                />
                {isDraggingFiles && <FolderDropOverlay opensInNewWindow />}
            </Tooltip.Provider>
        )
    }

    return (
        <div className="window">
            <TitleBar />
            <NotificationBanner />
            {gitCheck?.state === 'ok' && (
                <WelcomeScreen
                    gitVersion={gitCheck.version}
                    gitPath={gitCheck.path}
                    problem={openProblem}
                    onOpenFolder={(folder) => void open(window.api.openRepository(folder))}
                    onDismissProblem={() => setOpenProblem(null)}
                    onCreateInFolder={(folder) => void createInFolder(folder)}
                    onCloned={applyOpenResult}
                    onFailure={showOpenFailure}
                />
            )}
            {gitCheck !== null && gitCheck.state !== 'ok' && (
                <GitProblemScreen
                    check={gitCheck}
                    onCheckAgain={() => applyGitCheck(window.api.checkGit())}
                    onChooseLocation={() => applyGitCheck(window.api.chooseGitLocation())}
                />
            )}
            {trustRequest !== null && (
                <TrustDialog
                    path={trustRequest.path}
                    programs={trustRequest.programs}
                    onTrust={() => void open(window.api.trustPendingRepository())}
                    onCancel={() => setTrustRequest(null)}
                />
            )}
            {isDraggingFiles && <FolderDropOverlay opensInNewWindow={false} />}
        </div>
    )
}

export default App

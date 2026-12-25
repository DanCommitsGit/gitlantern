import { useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { OpenResult } from '../../../shared/gitlantern-api'
import { recentRepositoryMenuItems } from '../recent-repository-menu'
import { useRecentRepositories } from '../use-recent-repositories'
import { cloneAction } from '../command-search/repository-actions'
import { useSearchActions } from '../command-search/use-search-actions'
import { CloneDialog } from './CloneDialog'
import { EditorRecentsMenu } from './EditorRecentsMenu'
import { MissingRepositoryDialog } from './MissingRepositoryDialog'
import { RecentRepositoryRow } from './RecentRepositoryRow'
import { ContextMenu } from './ContextMenu'
import { WelcomeAction } from './WelcomeAction'
import { Wordmark } from './Wordmark'

function logRecentRepositoriesFailure(error: unknown): void {
    console.error('Could not read the recent repositories', error)
}

interface WelcomeScreenProps {
    gitVersion: string
    gitPath: string
    problem: Extract<OpenResult, { kind: 'not-a-repository' | 'folder-not-found' | 'failed' }> | null
    onOpenFolder(folder: string): void
    onDismissProblem(): void
    onCreateInFolder(folder: string): void
    onCloned(result: OpenResult, record: CommandRecord): void
    onFailure(error: unknown): void
}

export function WelcomeScreen({
    gitVersion,
    gitPath,
    problem,
    onOpenFolder,
    onDismissProblem,
    onCreateInFolder,
    onCloned,
    onFailure
}: WelcomeScreenProps): React.JSX.Element {
    // The URL the Clone dialog opens with, or null while it is closed.
    const [cloneUrl, setCloneUrl] = useState<string | null>(null)
    useSearchActions([cloneAction((url = '') => setCloneUrl(url))])
    const [missingPath, setMissingPath] = useState<string | null>(null)
    const {
        repositories: recentRepositories,
        statuses,
        readAt,
        reload: reloadRecentRepositories
    } = useRecentRepositories(true, null, logRecentRepositoriesFailure)

    async function chooseFolderThen(onChosen: (folder: string) => void): Promise<void> {
        try {
            const folder = await window.api.chooseFolder()
            if (folder !== null) onChosen(folder)
        } catch (error) {
            onFailure(error)
        }
    }

    return (
        <div className="flex flex-1 overflow-auto bg-sunken">
            <div className="m-auto flex w-160 max-w-[calc(100%-48px)] flex-col gap-6 py-6">
                <div className="flex flex-col gap-1">
                    <h1 className="font-mono text-display">
                        <Wordmark />
                    </h1>
                    <p className="text-ink-2">Git, with the commands in plain sight.</p>
                </div>

                {problem?.kind === 'not-a-repository' && (
                    <section className="panel message-card max-w-none">
                        <h2 className="text-head">This folder isn&apos;t a git repository</h2>
                        <p className="font-mono text-small text-ink-2">{problem.folder}</p>
                        <div className="output">{problem.message}</div>
                        <div className="flex items-center gap-2">
                            <button
                                className="button button-primary"
                                type="button"
                                onClick={() => onCreateInFolder(problem.folder)}
                            >
                                Create one here
                            </button>
                            <button
                                className="button"
                                type="button"
                                onClick={() => void chooseFolderThen(onOpenFolder)}
                            >
                                Choose another folder
                            </button>
                        </div>
                        <span className="command">git init</span>
                    </section>
                )}
                {problem?.kind === 'folder-not-found' && (
                    <section className="panel message-card max-w-none">
                        <h2 className="text-head">Folder not found</h2>
                        <p className="font-mono text-small break-all text-ink-2">{problem.folder}</p>
                        <div className="flex items-center gap-2">
                            <button
                                className="button button-primary"
                                type="button"
                                onClick={() => void chooseFolderThen(onOpenFolder)}
                            >
                                Choose another folder
                            </button>
                            <button className="button button-quiet" type="button" onClick={onDismissProblem}>
                                Cancel
                            </button>
                        </div>
                    </section>
                )}
                {problem?.kind === 'failed' && <div className="banner banner-danger">{problem.message}</div>}

                <div className="grid grid-cols-3 gap-3">
                    <WelcomeAction
                        title="Open"
                        description="A repository on this computer"
                        onClick={() => void chooseFolderThen(onOpenFolder)}
                    />
                    <WelcomeAction
                        title="Create"
                        description="Start a new one in a folder"
                        command="git init"
                        onClick={() => void chooseFolderThen(onCreateInFolder)}
                    />
                    <WelcomeAction
                        title="Clone"
                        description="A repository from a URL"
                        command="git clone"
                        onClick={() => setCloneUrl('')}
                    />
                </div>

                {recentRepositories.length > 0 && (
                    <section className="flex flex-col gap-1">
                        <h2 className="text-label text-ink-2">Recent</h2>
                        <ul className="panel">
                            {recentRepositories.map((repository) => (
                                <li key={repository.path}>
                                    <ContextMenu
                                        items={recentRepositoryMenuItems(
                                            repository.path,
                                            reloadRecentRepositories,
                                            onFailure
                                        )}
                                    >
                                        <button
                                            className="flex w-full cursor-pointer flex-col gap-0.5 px-3 py-1.5 text-left hover:bg-hover focus-visible:-outline-offset-2"
                                            type="button"
                                            onClick={() =>
                                                statuses[repository.path]?.kind === 'missing'
                                                    ? setMissingPath(repository.path)
                                                    : onOpenFolder(repository.path)
                                            }
                                        >
                                            <RecentRepositoryRow
                                                repository={repository}
                                                status={statuses[repository.path]}
                                                now={readAt}
                                            />
                                        </button>
                                    </ContextMenu>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                <EditorRecentsMenu onOpen={onOpenFolder} />

                <p className="text-small text-ink-3">
                    Using git {gitVersion} from {gitPath}
                </p>
            </div>
            {missingPath !== null && (
                <MissingRepositoryDialog
                    path={missingPath}
                    onOpenFolder={onOpenFolder}
                    onRemoved={reloadRecentRepositories}
                    onClose={() => setMissingPath(null)}
                />
            )}
            {cloneUrl !== null && (
                <CloneDialog
                    initialUrl={cloneUrl}
                    onCloned={(result, record) => {
                        setCloneUrl(null)
                        onCloned(result, record)
                    }}
                    onClose={() => setCloneUrl(null)}
                />
            )}
        </div>
    )
}

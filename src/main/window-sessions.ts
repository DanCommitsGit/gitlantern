import type { AppDataStore, WindowLink } from './repository-session'

export interface WindowSession {
    openRepositoryPath(): string | null
}

/**
 * The repository session of each window, keyed by the id of the window's webContents, and the list of open
 * repositories that the next start reopens.
 */
export class WindowSessions<Session extends WindowSession> {
    private readonly sessions = new Map<number, Session>()
    private readonly startupRepositories = new Map<number, string>()
    // Windows the user closed that stay hidden until their push ends.
    private readonly closedWindowIds = new Set<number>()
    private isQuitting = false

    constructor(private readonly store: Pick<AppDataStore, 'set'>) {}

    /** `startupRepository` is the repository the window opens when it starts, or null for the welcome screen. */
    add(windowId: number, session: Session, startupRepository: string | null = null): void {
        this.sessions.set(windowId, session)
        if (startupRepository !== null) this.startupRepositories.set(windowId, startupRepository)
    }

    get(windowId: number): Session {
        const session = this.sessions.get(windowId)
        if (session === undefined) throw new Error('This window has no repository session')
        return session
    }

    all(): Session[] {
        return [...this.sessions.values()]
    }

    windowIds(): number[] {
        return [...this.sessions.keys()]
    }

    /** The id of a window other than `exceptWindowId` whose open repository is `repositoryPath`, or null when none is. */
    windowShowing(repositoryPath: string, exceptWindowId: number | null = null): number | null {
        for (const [windowId, session] of this.sessions) {
            if (windowId !== exceptWindowId && session.openRepositoryPath() === repositoryPath)
                return windowId
        }
        return null
    }

    /** Links a window's session to the others. `showWindow` brings forward the window with the given id. */
    linkFor(windowId: number, showWindow: (windowId: number) => void): WindowLink {
        return {
            showInOtherWindow: (repositoryPath) => {
                const otherWindowId = this.windowShowing(repositoryPath, windowId)
                if (otherWindowId === null) return false
                showWindow(otherWindowId)
                return true
            },
            onRepositoryChanged: () => this.saveOpenRepositories()
        }
    }

    /**
     * The repository the window should open when it starts: the one it already has open after a reload, or else
     * the one it was given when it was created, which is returned only once.
     */
    takeStartupRepository(windowId: number): string | null {
        const openPath = this.get(windowId).openRepositoryPath()
        if (openPath !== null) return openPath
        const startupRepository = this.startupRepositories.get(windowId) ?? null
        this.startupRepositories.delete(windowId)
        return startupRepository
    }

    /** Saves the repository open in each window, unless the app is quitting. */
    saveOpenRepositories(): void {
        if (this.isQuitting) return
        const paths = [...this.sessions]
            .filter(([windowId]) => !this.closedWindowIds.has(windowId))
            .map(([, session]) => session.openRepositoryPath())
            .filter((path) => path !== null)
        this.store.set('openRepositories', [...new Set(paths)])
    }

    /** Forgets a closed window. The last window keeps its repository in the saved list, so the next start reopens it. */
    remove(windowId: number): void {
        if (!this.sessions.delete(windowId)) return
        this.startupRepositories.delete(windowId)
        this.closedWindowIds.delete(windowId)
        if (this.hasOpenWindows()) this.saveOpenRepositories()
    }

    /** Treats a window that the user closed but that stays hidden as closed, for the saved list. */
    markClosed(windowId: number): void {
        this.closedWindowIds.add(windowId)
        if (this.hasOpenWindows()) this.saveOpenRepositories()
    }

    markReopened(windowId: number): void {
        if (this.closedWindowIds.delete(windowId)) this.saveOpenRepositories()
    }

    private hasOpenWindows(): boolean {
        return this.sessions.size > this.closedWindowIds.size
    }

    /** Stops saving the list, so the windows that close while the app quits stay in it. */
    startQuitting(): void {
        this.isQuitting = true
    }

    cancelQuitting(): void {
        this.isQuitting = false
    }
}

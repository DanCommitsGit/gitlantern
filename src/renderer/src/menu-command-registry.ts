import type { MenuCommand } from '../../shared/app-menus'

/** The menu commands a window can run right now, each with the function that runs it. */
export class MenuCommandRegistry {
    private readonly handlers = new Map<MenuCommand, () => void>()
    private readonly listeners = new Set<() => void>()
    private runnable: readonly MenuCommand[] = []
    private isReportPending = false

    /** `report` receives the runnable commands after each change, once for all changes made in the same task. */
    constructor(private readonly report: (commands: MenuCommand[]) => void) {}

    /** Makes `command` runnable with `handler`. Returns a function that removes it again. */
    add(command: MenuCommand, handler: () => void): () => void {
        this.handlers.set(command, handler)
        this.changed()
        return () => {
            if (this.handlers.get(command) !== handler) return
            this.handlers.delete(command)
            this.changed()
        }
    }

    run(command: MenuCommand): void {
        this.handlers.get(command)?.()
    }

    readonly runnableCommands = (): readonly MenuCommand[] => this.runnable

    readonly subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
    }

    private changed(): void {
        this.runnable = [...this.handlers.keys()]
        this.listeners.forEach((listener) => listener())
        if (this.isReportPending) return
        this.isReportPending = true
        queueMicrotask(() => {
            this.isReportPending = false
            this.report([...this.runnable])
        })
    }
}

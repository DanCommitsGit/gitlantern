import type { MenuCommand, MenuState } from '../../shared/app-menus'

/** A window's runnable menu commands and their handlers, and its checked commands. */
export class MenuCommandRegistry {
    private readonly handlers = new Map<MenuCommand, () => void>()
    private readonly listeners = new Set<() => void>()
    private readonly checked = new Set<MenuCommand>()
    private state: MenuState = { runnable: [], checked: [] }
    private isReportPending = false

    /** `report` receives the state after each change, once for all changes made in the same task. */
    constructor(private readonly report: (state: MenuState) => void) {}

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

    /** Gives the item of `command` a check mark. Returns a function that removes it again. */
    check(command: MenuCommand): () => void {
        this.checked.add(command)
        this.changed()
        return () => {
            this.checked.delete(command)
            this.changed()
        }
    }

    run(command: MenuCommand): void {
        this.handlers.get(command)?.()
    }

    // The same object until something changes.
    readonly menuState = (): MenuState => this.state

    readonly subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
    }

    private changed(): void {
        this.state = { runnable: [...this.handlers.keys()], checked: [...this.checked] }
        this.listeners.forEach((listener) => listener())
        if (this.isReportPending) return
        this.isReportPending = true
        queueMicrotask(() => {
            this.isReportPending = false
            this.report(this.state)
        })
    }
}

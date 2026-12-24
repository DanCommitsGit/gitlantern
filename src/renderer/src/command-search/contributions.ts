type Source<Item> = () => readonly Item[]

/** Items that mounted components offer, read when needed. */
export class Contributions<Item> {
    private readonly sources = new Set<Source<Item>>()
    private readonly listeners = new Set<() => void>()
    private isNotifyPending = false

    /** Returns a function that removes the source again. */
    add(source: Source<Item>): () => void {
        this.sources.add(source)
        this.changed()
        return () => {
            this.sources.delete(source)
            this.changed()
        }
    }

    readonly read = (): Item[] => [...this.sources].flatMap((source) => source())

    /** Calls `listener` after sources are added or removed, once for all changes made in the same task. */
    subscribe(listener: () => void): () => void {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
    }

    private changed(): void {
        if (this.isNotifyPending) return
        this.isNotifyPending = true
        queueMicrotask(() => {
            this.isNotifyPending = false
            this.listeners.forEach((listener) => listener())
        })
    }
}

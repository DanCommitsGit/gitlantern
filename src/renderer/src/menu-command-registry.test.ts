import { describe, expect, it, vi } from 'vitest'
import { MenuCommandRegistry } from './menu-command-registry'

describe('MenuCommandRegistry', () => {
    it('makes a command runnable while its handler is added', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const handler = vi.fn()
        const remove = registry.add('fetch', handler)
        expect(registry.runnableCommands()).toEqual(['fetch'])

        registry.run('fetch')
        expect(handler).toHaveBeenCalledOnce()

        remove()
        expect(registry.runnableCommands()).toEqual([])
        registry.run('fetch')
        expect(handler).toHaveBeenCalledOnce()
    })

    it('keeps a newer handler when an older one for the same command is removed', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const removeOlder = registry.add('push', vi.fn())
        const newer = vi.fn()
        registry.add('push', newer)
        removeOlder()

        registry.run('push')
        expect(newer).toHaveBeenCalledOnce()
        expect(registry.runnableCommands()).toEqual(['push'])
    })

    it('reports once for all the changes made in one task', async () => {
        const report = vi.fn()
        const registry = new MenuCommandRegistry(report)
        registry.add('fetch', vi.fn())
        const removePull = registry.add('pull', vi.fn())
        registry.add('push', vi.fn())
        removePull()

        await Promise.resolve()
        expect(report).toHaveBeenCalledExactlyOnceWith(['fetch', 'push'])
    })

    it('tells subscribers about each change', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const listener = vi.fn()
        registry.subscribe(listener)
        registry.add('newTag', vi.fn())()
        expect(listener).toHaveBeenCalledTimes(2)
    })
})

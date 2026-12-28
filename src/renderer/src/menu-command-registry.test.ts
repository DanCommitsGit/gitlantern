import { describe, expect, it, vi } from 'vitest'
import { MenuCommandRegistry } from './menu-command-registry'

describe('MenuCommandRegistry', () => {
    it('makes a command runnable while its handler is added', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const handler = vi.fn()
        const remove = registry.add('fetch', handler)
        expect(registry.menuState().runnable).toEqual(['fetch'])

        registry.run('fetch')
        expect(handler).toHaveBeenCalledOnce()

        remove()
        expect(registry.menuState().runnable).toEqual([])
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
        expect(registry.menuState().runnable).toEqual(['push'])
    })

    it('reports once for all the changes made in one task', async () => {
        const report = vi.fn()
        const registry = new MenuCommandRegistry(report)
        registry.add('fetch', vi.fn())
        const removePull = registry.add('pull', vi.fn())
        registry.add('push', vi.fn())
        removePull()

        await Promise.resolve()
        expect(report).toHaveBeenCalledExactlyOnceWith({
            runnable: ['fetch', 'push'],
            checked: [],
            labels: {}
        })
    })

    it('keeps a newer name when an older one for the same command is removed', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const removeOlder = registry.setLabel('switchBranch', 'Switch from main…')
        registry.setLabel('switchBranch', 'Switch from next…')
        removeOlder()
        expect(registry.menuState().labels).toEqual({ switchBranch: 'Switch from next…' })
    })

    it('keeps a command checked until its check mark is removed', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const uncheck = registry.check('commandBar')
        expect(registry.menuState().checked).toEqual(['commandBar'])
        uncheck()
        expect(registry.menuState().checked).toEqual([])
    })

    it('tells subscribers about each change', () => {
        const registry = new MenuCommandRegistry(vi.fn())
        const listener = vi.fn()
        registry.subscribe(listener)
        registry.add('newTag', vi.fn())()
        expect(listener).toHaveBeenCalledTimes(2)
    })
})

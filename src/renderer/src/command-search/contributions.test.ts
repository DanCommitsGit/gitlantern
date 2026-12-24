import { describe, expect, it, vi } from 'vitest'
import { Contributions } from './contributions'

describe('Contributions', () => {
    it('tells subscribers about sources that come and go, not about what a source holds', async () => {
        const contributions = new Contributions<string>()
        const listener = vi.fn()
        contributions.subscribe(listener)
        let items = ['fix']
        const remove = contributions.add(() => items)
        await Promise.resolve()
        expect(listener).toHaveBeenCalledTimes(1)

        items = ['fix', 'feature']
        await Promise.resolve()
        expect(listener).toHaveBeenCalledTimes(1)
        expect(contributions.read()).toEqual(['fix', 'feature'])

        remove()
        await Promise.resolve()
        expect(listener).toHaveBeenCalledTimes(2)
    })
})

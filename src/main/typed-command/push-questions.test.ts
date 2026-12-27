import { describe, expect, it } from 'vitest'
import { questionForPush } from './push-questions'

describe('questionForPush', () => {
    it.each([
        [{ overwritten: ['main'], deleted: [] }, 'Overwrite main on origin?', 'Force push'],
        [{ overwritten: [], deleted: ['fix'] }, 'Delete fix on origin?', 'Delete'],
        [
            { overwritten: ['main'], deleted: ['fix'] },
            'Overwrite main and delete fix on origin?',
            'Force push'
        ]
    ])('asks about %j', (refs, title, confirmLabel) => {
        expect(questionForPush({ ...refs, remote: 'origin' })).toMatchObject({ title, confirmLabel })
    })

    it('asks nothing about a push that loses nothing', () => {
        expect(questionForPush({ overwritten: [], deleted: [], remote: 'origin' })).toBeNull()
    })
})

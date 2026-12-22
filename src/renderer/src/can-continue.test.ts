import { describe, expect, it } from 'vitest'
import type { FileChange, RepositoryStatus } from '../../shared/repository-types'
import { canContinue } from './can-continue'

const headMessage = { summary: 'Parse tags', description: 'Reads #tags' }
const empty = { summary: '', description: '' }

function pausedStatus(unstaged: string[] = [], staged: string[] = []): RepositoryStatus {
    const changesOf = (statuses: string[]): FileChange[] =>
        statuses.map((status) => ({ path: 'a.txt', status }) as FileChange)
    return {
        unstaged: changesOf(unstaged),
        staged: changesOf(staged),
        operation: { pause: { headMessage } }
    } as RepositoryStatus
}

describe('canContinue at a pause', () => {
    it('is on with an empty form, or with the message of HEAD', () => {
        expect(canContinue(pausedStatus(['?']), empty)).toBe(true)
        expect(canContinue(pausedStatus(), { ...headMessage, summary: ' Parse tags ' })).toBe(true)
    })

    it('is off while changes or a typed message would be left behind', () => {
        expect(canContinue(pausedStatus(['M']), empty)).toBe(false)
        expect(canContinue(pausedStatus([], ['A']), empty)).toBe(false)
        expect(canContinue(pausedStatus(), { summary: 'New', description: '' })).toBe(false)
        expect(canContinue(pausedStatus(), { ...headMessage, description: '' })).toBe(false)
    })
})

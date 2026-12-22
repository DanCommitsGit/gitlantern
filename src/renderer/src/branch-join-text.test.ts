import { describe, expect, it } from 'vitest'
import { expectedConflictsHeading } from './branch-join-text'

describe('expectedConflictsHeading', () => {
    it.each([
        [['a.txt'], 'Git expects a conflict in this file:'],
        [['docs/'], 'Git expects a conflict in this folder:'],
        [['a.txt', 'b.txt'], 'Git expects conflicts in these files:'],
        [['a.txt', 'docs/'], 'Git expects conflicts here:']
    ])('introduces %j', (paths, heading) => {
        expect(expectedConflictsHeading(paths)).toBe(heading)
    })
})

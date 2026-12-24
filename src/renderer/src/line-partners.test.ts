import { describe, expect, it } from 'vitest'
import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import { alignDiff } from './diff-alignment'
import { oldPartners } from './line-partners'

// Lines written as git writes them, such as '-removed' or '+added'.
function hunkOf(...written: string[]): DiffHunk {
    let oldNumber = 1
    let newNumber = 1
    const lines = written.map((line): DiffLine => {
        const kind = line[0] === '-' ? 'removed' : line[0] === '+' ? 'added' : 'context'
        return {
            kind,
            oldLineNumber: kind === 'added' ? null : oldNumber++,
            newLineNumber: kind === 'removed' ? null : newNumber++,
            text: line.slice(1)
        }
    })
    return { header: written.join('\n'), lines }
}

const partnersOf = (...written: string[]): [number, number][] => [
    ...oldPartners(alignDiff([hunkOf(...written)])[0])
]

describe('oldPartners', () => {
    it('pairs lines in order when a change has as many new lines as old ones', () => {
        expect(partnersOf(' 1', '-2', '-3', '+two', '+three', ' 4')).toEqual([
            [3, 1],
            [4, 2]
        ])
    })

    it('pairs only lines sharing a word when the counts differ', () => {
        expect(
            partnersOf(
                '-const total = price(item)',
                '-save(total)',
                '+const total = price(item, tax)',
                '+log(total)',
                '+save(total, user)'
            )
        ).toEqual([
            [2, 0],
            [4, 1]
        ])
    })

    it('never pairs lines of different changes', () => {
        expect(partnersOf('-first', ' unchanged', '+second')).toEqual([])
    })
})

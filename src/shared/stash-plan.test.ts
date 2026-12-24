import { describe, expect, it } from 'vitest'
import type { FileChange } from './repository-types'
import { planStash } from './stash-plan'

// new.txt has only its name in the index.
const named: FileChange = { path: 'new.txt', status: 'A' }
const modified: FileChange = { path: 'a.txt', status: 'M' }
const staged: FileChange = { path: 'b.txt', status: 'M' }
const untracked: FileChange = { path: 'u.txt', status: '?' }

function plan(
    files: string[],
    status: { staged?: FileChange[]; unstaged: FileChange[] },
    keepStaged = false,
    ignoredNames: string[] = []
): ReturnType<typeof planStash> {
    const request = { message: '', files, keepStaged }
    return planStash(request, { staged: [], ...status }, ignoredNames)
}

describe('planStash with a file that has only a name in the index', () => {
    it('stashes it as an untracked file, from a copy of the index without the name', () => {
        expect(plan(['a.txt', 'new.txt'], { unstaged: [modified, named] })).toMatchObject({
            kind: 'all',
            action: { typedArguments: ['stash', 'push', '--include-untracked'], differsFromTyped: true },
            unstageInCopy: ['new.txt'],
            restorePaths: ['new.txt']
        })
    })

    it('takes an unpicked name out of the copy only', () => {
        expect(plan(['a.txt'], { unstaged: [modified, named] })).toMatchObject({
            kind: 'all',
            action: { typedArguments: ['stash', 'push'] },
            unstageInCopy: ['new.txt'],
            restorePaths: []
        })
    })

    it('passes paths to git when another untracked file is picked and new.txt is not', () => {
        expect(plan(['u.txt'], { unstaged: [untracked, named] })).toMatchObject({
            kind: 'picked',
            action: { typedArguments: ['stash', 'push', '--include-untracked', '--', 'u.txt'] },
            unstageInCopy: ['new.txt'],
            restorePaths: []
        })
    })

    it.each([
        [false, ['new.txt', 'b.txt']],
        [true, ['new.txt']]
    ])(
        'lists the paths to put back after a stash without paths, keep staged %s',
        (keepStaged, restorePaths) => {
            const status = { staged: [staged], unstaged: [named] }

            expect(plan(['b.txt', 'new.txt'], status, keepStaged)).toMatchObject({
                kind: 'all',
                restorePaths
            })
        }
    )

    it('takes the deleted file git paired the name with', () => {
        const renamed: FileChange = { path: 'new.txt', originalPath: 'old.txt', status: 'R' }

        expect(plan(['new.txt'], { unstaged: [modified, renamed] })).toMatchObject({
            kind: 'picked',
            action: {
                typedArguments: ['stash', 'push', '--include-untracked', '--', 'new.txt', 'old.txt']
            },
            unstageInCopy: ['new.txt'],
            restorePaths: ['new.txt']
        })
    })

    it('takes only the new file when git calls the name a copy', () => {
        const copied: FileChange = { path: 'new.txt', originalPath: 'a.txt', status: 'C' }

        expect(plan(['new.txt'], { unstaged: [modified, copied] })).toMatchObject({
            action: { typedArguments: ['stash', 'push', '--include-untracked', '--', 'new.txt'] }
        })
    })

    it('stashes a name .gitignore matches as an ignored file', () => {
        expect(plan(['new.txt'], { unstaged: [named] }, false, ['new.txt'])).toMatchObject({
            kind: 'picked',
            action: { typedArguments: ['stash', 'push', '--all', '--', 'new.txt'] },
            unstageInCopy: ['new.txt'],
            restorePaths: ['new.txt']
        })
    })
})

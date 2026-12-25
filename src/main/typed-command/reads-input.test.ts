import { describe, expect, it } from 'vitest'
import { readsInput } from './reads-input'

const read = (command: string): boolean => readsInput(command.split(' '))

describe('readsInput', () => {
    it.each([
        'commit -F -',
        'commit -aF- ',
        'commit --file=-',
        'tag -F - v1',
        'notes add -F - HEAD',
        'commit-tree HEAD^{tree} -F -',
        'apply',
        'apply -',
        'apply -p 1 --cached',
        'am',
        'am -C 3',
        'mailinfo message patch',
        'patch-id --stable',
        'interpret-trailers --trailer sob:me',
        'stripspace',
        'mktree --batch',
        'mktag',
        'unpack-objects',
        'index-pack --stdin',
        'credential fill',
        'fast-import',
        'blame --contents - file',
        'hash-object --stdin',
        'hash-object --stdin-paths',
        'cat-file --batch',
        'cat-file --batch-check=%(objectname)',
        'log --stdin',
        '-C folder add --pathspec-from-file=-',
        'add --pathspec-from-file -'
    ])('knows that git %s reads input', (command) => {
        expect(read(command)).toBe(true)
    })

    it.each([
        'commit -m -',
        'commit -F message.txt',
        'checkout -',
        'switch -',
        'merge -',
        'rebase -',
        'apply change.patch',
        'apply -h',
        'am mail.mbox',
        'am --continue',
        'am -r',
        'am --show-current-patch=diff',
        'interpret-trailers message.txt',
        'index-pack file.pack',
        'credential capability',
        'shortlog',
        'shortlog -sn -- file',
        'cat-file --batch-all-objects --batch-check',
        'log -- --stdin',
        'status'
    ])('knows that git %s does not', (command) => {
        expect(read(command)).toBe(false)
    })
})

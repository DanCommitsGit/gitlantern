import { describe, expect, it } from 'vitest'
import { changesRepository } from './repository-lock'

describe('which commands change the repository', () => {
    it.each([
        'git commit -m Message',
        'git add notes.txt',
        'git restore notes.txt',
        'git switch main',
        'git reflog delete HEAD@{1}',
        'git reflog expire --all',
        'git stash push',
        'GIT_EDITOR=true git rebase --continue'
    ])('counts %s', (command) => {
        expect(changesRepository(command)).toBe(true)
    })

    it.each([
        'git diff',
        'git log --oneline',
        'git show a1b2c3d',
        'git blame notes.txt',
        'git reflog',
        'git reflog show main',
        'code notes.txt',
        'Ctrl+C'
    ])('passes %s', (command) => {
        expect(changesRepository(command)).toBe(false)
    })
})

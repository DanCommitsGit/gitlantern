import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readMergePreview, readSquashMessage } from './branch-joins'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('joining a remote branch', () => {
    let repository: TestRepository
    let gitPath: string

    function commitFile(path: string, contents: string, message: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
    }

    const target = (): { gitPath: string; repositoryPath: string } => ({
        gitPath,
        repositoryPath: repository.path
    })

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    // Only origin/feature has the two commits after Start. main is checked out at Start.
    beforeEach(() => {
        repository = createTestRepository()
        commitFile('notes.txt', 'start\n', 'Start')
        repository.git('switch', '-qc', 'feature')
        commitFile('one.txt', 'one\n', 'Add one')
        commitFile('two.txt', 'two\n', 'Add two')
        repository.git('switch', '-q', 'main')
        repository.git('update-ref', 'refs/remotes/origin/feature', 'feature')
        repository.git('branch', '-qD', 'feature')
    })

    afterEach(() => {
        repository.remove()
    })

    it('says it can fast-forward, with the message git would write', async () => {
        expect(await readMergePreview(target(), 'origin/feature')).toMatchObject({
            message: "Merge remote-tracking branch 'origin/feature'",
            isMerged: false,
            canFastForward: true,
            conflictingPaths: []
        })
    })

    it('names the files that would conflict', async () => {
        commitFile('one.txt', 'main\n', 'Add one on main')

        expect(await readMergePreview(target(), 'origin/feature')).toMatchObject({
            canFastForward: false,
            conflictingPaths: ['one.txt']
        })
    })

    it('says when the current branch already has every commit', async () => {
        repository.git('merge', '-q', 'origin/feature')

        expect(await readMergePreview(target(), 'origin/feature')).toMatchObject({
            isMerged: true,
            canFastForward: false,
            conflictingPaths: []
        })
    })

    it('writes the squash message from its commits', async () => {
        repository.git('merge', '-q', '--squash', 'origin/feature')

        expect(await readSquashMessage(target(), 'origin/feature', 'commit-subjects')).toEqual({
            summary: 'origin/feature',
            description: '- Add one\n- Add two'
        })
    })

    it('prefers a local branch of the same name', async () => {
        repository.git('branch', 'origin/feature', 'main')

        expect(await readMergePreview(target(), 'origin/feature')).toMatchObject({
            message: "Merge branch 'origin/feature'",
            isMerged: true
        })
    })
})

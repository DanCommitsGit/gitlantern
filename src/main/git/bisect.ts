import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Bisect } from '../../shared/repository-types'
import { readGitFolders } from './git-folders'
import { readGitFile } from './read-git-file'
import { readShortCommit } from './read-short-commit'
import { readGitOutput, type GitRepository } from './run-git'

/** Whether `git bisect` is running in this worktree. */
export async function hasBisect(repository: GitRepository): Promise<boolean> {
    const [gitFolder] = await readGitFolders(repository)
    return existsSync(join(gitFolder, 'BISECT_START'))
}

/** The words the running bisect uses for good and bad. */
export async function readBisectTerms(gitFolder: string): Promise<{ goodTerm: string; badTerm: string }> {
    // The bad term's line comes first. Git writes the file once a term is used.
    const [badTerm = 'bad', goodTerm = 'good'] =
        (await readGitFile(gitFolder, 'BISECT_TERMS'))?.split('\n') ?? []
    return { goodTerm, badTerm }
}

// BISECT_NAMES holds the paths the bisect started with, each in single quotes as a shell reads them. A quote or
// an exclamation mark in a path is written outside the quotes, after a backslash.
function parsePaths(names: string): string[] {
    return [...names.matchAll(/'((?:[^']|'\\['!]')*)'/g)].map((match) =>
        match[1].replace(/'\\(['!])'/g, '$1')
    )
}

// Whether HEAD or a marked commit would be on no branch once the bisect ends.
async function hasCommitsOnNoBranch(repository: GitRepository, gitFolder: string): Promise<boolean> {
    const start = await readGitFile(gitFolder, 'BISECT_START')
    const output = await readGitOutput(repository, [
        'rev-list',
        // The branch the bisect started on may be gone.
        '--ignore-missing',
        '--max-count=1',
        'HEAD',
        // The marked commits, which lose these refs when the bisect ends.
        '--glob=refs/bisect/*',
        '--not',
        '--branches',
        '--tags',
        '--remotes',
        ...(start === null ? [] : [start]),
        '--'
    ])
    return output.trim() !== ''
}

async function readMarks(repository: GitRepository): Promise<Map<string, string>> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        '--format=%(refname:lstrip=2) %(objectname)',
        'refs/bisect/'
    ])
    return new Map(
        output
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => line.split(' ') as [string, string])
    )
}

/** The running bisect, started in GitLantern or elsewhere, or null when none runs. */
export async function readBisect(repository: GitRepository): Promise<Bisect | null> {
    const [gitFolder] = await readGitFolders(repository)
    if (!existsSync(join(gitFolder, 'BISECT_START'))) return null

    const terms = {
        ...(await readBisectTerms(gitFolder)),
        hasCommitsOnNoBranch: await hasCommitsOnNoBranch(repository, gitFolder)
    }
    const marks = await readMarks(repository)
    const badHash = marks.get(terms.badTerm)
    const goodHashes = [...marks]
        .filter(([name]) => name.startsWith(`${terms.goodTerm}-`))
        .map(([, hash]) => hash)
    // With --no-checkout, git marks BISECT_HEAD in place of HEAD.
    const tested = existsSync(join(gitFolder, 'BISECT_HEAD')) ? 'BISECT_HEAD' : 'HEAD'
    const testedHash = (await readGitOutput(repository, ['rev-parse', '--verify', tested])).trim()
    let markedAs: 'good' | 'bad' | null = null
    if (testedHash === badHash) markedAs = 'bad'
    else if (goodHashes.includes(testedHash)) markedAs = 'good'

    if (badHash === undefined || goodHashes.length === 0) {
        const missing = badHash !== undefined ? 'good' : goodHashes.length > 0 ? 'bad' : 'both'
        return {
            ...terms,
            step: 'mark',
            missing,
            commit: await readShortCommit(repository, tested),
            markedAs
        }
    }

    const range = [
        ...(existsSync(join(gitFolder, 'BISECT_FIRST_PARENT')) ? ['--first-parent'] : []),
        badHash,
        '--not',
        ...goodHashes,
        '--',
        ...parsePaths((await readGitFile(gitFolder, 'BISECT_NAMES')) ?? '')
    ]
    const skippedHashes = new Set(
        [...marks].filter(([name]) => name.startsWith('skip-')).map(([, hash]) => hash)
    )
    if (skippedHashes.size > 0) {
        const candidates = (await readGitOutput(repository, ['rev-list', ...range]))
            .split('\n')
            .filter(Boolean)
        const hasUntried = candidates.some((hash) => hash !== badHash && !skippedHashes.has(hash))
        if (!hasUntried && candidates.some((hash) => skippedHashes.has(hash))) {
            return { ...terms, step: 'undecided', commitCount: new Set([...candidates, badHash]).size }
        }
    }

    // Git has nothing to test when one commit is marked both ways, or no commit in the range changes the paths.
    if ((await readGitOutput(repository, ['rev-list', '--max-count=1', ...range])) === '') {
        return { ...terms, step: 'stuck' }
    }

    const variables = await readGitOutput(repository, ['rev-list', '--bisect-vars', ...range])
    const nextHash = /^bisect_rev='?([0-9a-f]*)'?$/m.exec(variables)?.[1]
    // Until git has checked that every good commit leads to the bad one, it may still test a merge base.
    if (nextHash === badHash && existsSync(join(gitFolder, 'BISECT_ANCESTORS_OK'))) {
        const commit = await readShortCommit(repository, badHash)
        return { ...terms, step: 'found', commitHash: badHash, commit }
    }
    const stepsLeft = Number(/^bisect_steps=(\d+)$/m.exec(variables)?.[1] ?? 0)
    return {
        ...terms,
        step: 'test',
        commit: await readShortCommit(repository, tested),
        markedAs,
        // git says 0 steps while one commit still waits for a mark.
        stepsLeft: Math.max(stepsLeft, 1)
    }
}

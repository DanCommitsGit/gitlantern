import parseDiff from 'parse-diff'
import { comparedFilesRange, type BranchComparison } from '../../shared/branch-comparison'
import type { DiffHunk, DiffLine, FileChange, FileDiff, FileSource } from '../../shared/repository-types'
import { COMMIT_SHOW_OPTIONS } from './commit-files'
import { readConflictFile } from './conflict-file'
import { readFileSource } from './file-contents'
import { runGit, type GitRepository } from './run-git'

const LARGE_DIFF_LINE_COUNT = 5000
const NO_NEWLINE_MARKER = '\\'
const COMMON_DIFF_OPTIONS = ['--no-ext-diff', '--no-color']

const whitespaceOptions = (ignoreWhitespace: boolean): string[] => (ignoreWhitespace ? ['-w'] : [])

// applyPatch leaves ignoreWhitespace off: a patch from a -w diff doesn't apply.
export function diffArguments(change: FileChange, staged: boolean, ignoreWhitespace = false): string[] {
    if (change.status === '?') {
        return [
            '--no-optional-locks',
            'diff',
            ...COMMON_DIFF_OPTIONS,
            ...whitespaceOptions(ignoreWhitespace),
            '--no-index',
            '--',
            '/dev/null',
            change.path
        ]
    }

    return [
        '--literal-pathspecs',
        '--no-optional-locks',
        'diff',
        ...COMMON_DIFF_OPTIONS,
        ...whitespaceOptions(ignoreWhitespace),
        ...(staged ? ['--cached'] : []),
        '--',
        change.path,
        ...(change.originalPath === undefined ? [] : [change.originalPath])
    ]
}

function toDiffLine(change: parseDiff.Change): DiffLine {
    if (change.content.startsWith(NO_NEWLINE_MARKER)) {
        return {
            kind: 'no-newline',
            oldLineNumber: null,
            newLineNumber: null,
            text: change.content.slice(2)
        }
    }

    const text = change.content.slice(1).replace(/\r$/, '')
    if (change.type === 'add') {
        return { kind: 'added', oldLineNumber: null, newLineNumber: change.ln, text }
    }
    if (change.type === 'del') {
        return { kind: 'removed', oldLineNumber: change.ln, newLineNumber: null, text }
    }
    return { kind: 'context', oldLineNumber: change.ln1, newLineNumber: change.ln2, text }
}

export function toHunk(chunk: parseDiff.Chunk): DiffHunk {
    return { header: chunk.content, lines: chunk.changes.map(toDiffLine) }
}

// Header lines that describe the change, without the ones naming the file and its object ids.
function changeDetails(diffText: string): string {
    return diffText
        .split('\n')
        .filter((line) => line !== '' && !/^(diff |index |--- |\+\+\+ )/.test(line))
        .join('\n')
}

function countLines(output: Buffer): number {
    let lineCount = 0
    for (const byte of output) {
        if (byte === 0x0a) lineCount++
    }
    return lineCount
}

// Counts a last line that has no line break.
function fileLineCount(contents: Buffer): number {
    const endsWithoutLineBreak = contents.length > 0 && contents[contents.length - 1] !== 0x0a
    return countLines(contents) + (endsWithoutLineBreak ? 1 : 0)
}

function lastNewLineNumber(hunks: DiffHunk[]): number {
    const lastHunk = hunks.at(-1)
    return Math.max(0, ...(lastHunk?.lines.map((line) => line.newLineNumber ?? 0) ?? []))
}

async function toFileDiff(
    diffOutput: Buffer,
    showLarge: boolean,
    ignoreWhitespace: boolean,
    repository: GitRepository,
    sources: { old: FileSource | null; new: FileSource | null }
): Promise<FileDiff> {
    const lineCount = countLines(diffOutput)
    if (!showLarge && lineCount > LARGE_DIFF_LINE_COUNT) return { kind: 'too-large', lineCount }

    const diffText = diffOutput.toString()
    const chunks = parseDiff(diffText).flatMap((file) => file.chunks)
    if (chunks.length > 0) {
        const hunks = chunks.map(toHunk)
        const contents =
            sources.new === null ? Buffer.alloc(0) : await readFileSource(repository, sources.new)
        const newLineCount = contents === null ? null : fileLineCount(contents)
        return {
            kind: 'text',
            hunks,
            reachesEndOfFile: newLineCount === lastNewLineNumber(hunks),
            ignoresWhitespace: ignoreWhitespace,
            oldSource: sources.old,
            newSource: sources.new,
            newLineCount
        }
    }
    // -w prints nothing at all for a file whose only changes are whitespace.
    if (ignoreWhitespace && diffOutput.length === 0) return { kind: 'whitespace-only' }

    const details = changeDetails(diffText)
    return details.includes('Binary files') || details.includes('GIT binary patch')
        ? { kind: 'binary', details }
        : { kind: 'no-content-change', details }
}

export async function readFileDiff(
    repository: GitRepository,
    change: FileChange,
    staged: boolean,
    showLarge: boolean,
    ignoreWhitespace: boolean
): Promise<FileDiff> {
    // Git prints a combined diff for a conflicted file, which has its own view.
    if (change.status === 'U')
        return { kind: 'conflict', conflict: await readConflictFile(repository, change.path) }

    const result = await runGit({
        ...repository,
        gitArguments: diffArguments(change, staged, ignoreWhitespace)
    })

    // --no-index exits 1 when the files differ, which is always true here.
    const failed = change.status === '?' ? result.exitCode > 1 : result.exitCode !== 0
    if (failed) throw new Error(result.stderr.toString().trim())

    const oldPath = change.originalPath ?? change.path
    // An unstaged A is a file with only its name in the index, so it has no old side either.
    const isAdded = change.status === '?' || change.status === 'A'
    return toFileDiff(result.stdout, showLarge, ignoreWhitespace, repository, {
        old: isAdded ? null : { kind: 'object', objectName: `${staged ? 'HEAD' : ''}:${oldPath}` },
        new:
            change.status === 'D'
                ? null
                : staged
                  ? { kind: 'object', objectName: `:0:${change.path}` }
                  : { kind: 'working-tree', path: change.path }
    })
}

// Where each side of the diff is read from. The old side is null for an added file or no old revision, and the
// new side is null for a deleted file.
function revisionSources(
    change: FileChange,
    oldRevision: string | null,
    newRevision: string
): { old: FileSource | null; new: FileSource | null } {
    const oldPath = change.originalPath ?? change.path
    return {
        old:
            change.status === 'A' || oldRevision === null
                ? null
                : { kind: 'object', objectName: `${oldRevision}:${oldPath}` },
        new: change.status === 'D' ? null : { kind: 'object', objectName: `${newRevision}:${change.path}` }
    }
}

export async function readCommitFileDiff(
    repository: GitRepository,
    commitHash: string,
    change: FileChange,
    showLarge: boolean,
    ignoreWhitespace: boolean
): Promise<FileDiff> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--literal-pathspecs',
            '--no-optional-locks',
            'show',
            '--format=',
            ...COMMON_DIFF_OPTIONS,
            ...whitespaceOptions(ignoreWhitespace),
            ...COMMIT_SHOW_OPTIONS,
            '--end-of-options',
            commitHash,
            '--',
            change.path,
            ...(change.originalPath === undefined ? [] : [change.originalPath])
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    return toFileDiff(
        result.stdout,
        showLarge,
        ignoreWhitespace,
        repository,
        // A merge commit is compared with its first parent.
        revisionSources(change, `${commitHash}^`, commitHash)
    )
}

export async function readComparedFileDiff(
    repository: GitRepository,
    comparison: BranchComparison,
    change: FileChange,
    showLarge: boolean,
    ignoreWhitespace: boolean
): Promise<FileDiff> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            '--literal-pathspecs',
            '--no-optional-locks',
            'diff',
            ...COMMON_DIFF_OPTIONS,
            ...whitespaceOptions(ignoreWhitespace),
            '--find-renames',
            '--end-of-options',
            comparedFilesRange(comparison),
            '--',
            change.path,
            ...(change.originalPath === undefined ? [] : [change.originalPath])
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const mergeBase = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'merge-base',
            '--end-of-options',
            comparison.baseName,
            comparison.branchName
        ]
    })
    const mergeBaseHash = mergeBase.exitCode === 0 ? mergeBase.stdout.toString().trim() : null
    return toFileDiff(
        result.stdout,
        showLarge,
        ignoreWhitespace,
        repository,
        revisionSources(change, mergeBaseHash, comparison.branchName)
    )
}

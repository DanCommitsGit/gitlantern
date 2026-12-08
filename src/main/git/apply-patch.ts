import parseDiff from 'parse-diff'
import type { CommandRecord } from '../../shared/command-record'
import { applyPatchAction, type PatchRequest } from '../../shared/git-actions'
import { buildPatch } from '../../shared/partial-patch'
import type { DiffHunk } from '../../shared/repository-types'
import { diffArguments, toHunk } from './file-diff'
import { runAction } from './run-action'
import { runGit, type GitRepository } from './run-git'

function isSameHunk(first: DiffHunk, second: DiffHunk): boolean {
    return (
        first.header === second.header &&
        first.lines.length === second.lines.length &&
        first.lines.every((line, index) => {
            const other = second.lines[index]
            return line.kind === other.kind && line.text === other.text
        })
    )
}

/**
 * Stages, unstages or restores one hunk of a file's diff, or some of its changed lines, with `git apply`. Reads the
 * diff again and refuses when the hunk is no longer in it.
 */
export async function applyPatch(repository: GitRepository, request: PatchRequest): Promise<CommandRecord> {
    const { change, operation } = request
    if (change.status === 'U') throw new Error(`${change.path} has a conflict`)
    if (operation === 'restore' && change.status === '?') {
        throw new Error(`${change.path} is a new file, so there is nothing to restore it to`)
    }

    const result = await runGit({
        ...repository,
        gitArguments: diffArguments(change, operation === 'unstage')
    })
    // --no-index exits 1 when the files differ, which is always true here.
    if (change.status === '?' ? result.exitCode > 1 : result.exitCode !== 0) {
        throw new Error(result.stderr.toString().trim())
    }

    const diffText = result.stdout.toString()
    const file = parseDiff(diffText)[0]
    const chunk = file?.chunks.find((candidate) => isSameHunk(toHunk(candidate), request.hunk))
    if (chunk === undefined) throw new Error(`${change.path} changed since its diff was shown. Try again.`)

    const patch = buildPatch(
        {
            path: change.path,
            mode: /^(?:new|deleted) file mode (\d+)$/m.exec(diffText)?.[1] ?? '100644',
            isNew: change.status === '?' || file.new === true,
            isDeleted: file.deleted === true
        },
        {
            oldStart: chunk.oldStart,
            oldCount: chunk.oldLines,
            newStart: chunk.newStart,
            newCount: chunk.newLines,
            lines: chunk.changes.map((line) => line.content)
        },
        request.pickedLineIndexes === null ? null : new Set(request.pickedLineIndexes),
        operation === 'stage' ? 'forward' : 'reverse'
    )
    if (patch === null) throw new Error('None of the picked lines is a change')

    return runAction(repository, applyPatchAction(operation, patch))
}

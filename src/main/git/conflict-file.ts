import type { ConflictFile } from '../../shared/repository-types'
import { DEFAULT_CONFLICT_MARKER_SIZE } from '../../shared/conflict-text'
import { readConflictMarkerSizes } from './conflict-markers'
import { readBlob, readWorkingFile, writeWorkingFile } from './file-contents'
import { readGitOutput, type GitRepository } from './run-git'

// Stage 2 holds ours and stage 3 theirs; a side that deleted the file has no stage.
async function readConflictStages(repository: GitRepository, path: string): Promise<Set<string>> {
    const output = await readGitOutput(repository, [
        '--literal-pathspecs',
        'ls-files',
        '-u',
        '-z',
        '--',
        path
    ])
    return new Set(
        output
            .split('\0')
            .filter((entry) => entry !== '')
            .map((entry) => entry.split('\t')[0].split(' ')[2])
    )
}

// Null for contents that aren't UTF-8 text, which the resolver can't show or write back unchanged.
function textOf(contents: Buffer | null): string | null {
    if (contents === null || contents.includes(0)) return null
    try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(contents)
    } catch {
        return null
    }
}

export async function readConflictFile(repository: GitRepository, path: string): Promise<ConflictFile> {
    const stages = await readConflictStages(repository, path)
    if (stages.size === 0) throw new Error(`${path} has no conflict`)
    const hasOurs = stages.has('2')
    const hasTheirs = stages.has('3')
    if (!hasOurs || !hasTheirs) {
        return { kind: 'deleted', deletedBy: !hasOurs && !hasTheirs ? 'both' : hasOurs ? 'theirs' : 'ours' }
    }

    const text = textOf(await readWorkingFile(repository, path))
    if (text === null) return { kind: 'binary' }

    const [sizes, ours, theirs] = await Promise.all([
        readConflictMarkerSizes(repository, [path]),
        readBlob(repository, `:2:${path}`),
        readBlob(repository, `:3:${path}`)
    ])
    return {
        kind: 'text',
        text,
        markerSize: sizes.get(path) ?? DEFAULT_CONFLICT_MARKER_SIZE,
        ours: textOf(ours),
        theirs: textOf(theirs)
    }
}

/** Saves the resolver's text over a file that still has a conflict. Refuses any other file. */
export async function writeConflictFile(
    repository: GitRepository,
    path: string,
    text: string
): Promise<void> {
    if ((await readConflictStages(repository, path)).size === 0) throw new Error(`${path} has no conflict`)
    await writeWorkingFile(repository, path, Buffer.from(text, 'utf8'))
}

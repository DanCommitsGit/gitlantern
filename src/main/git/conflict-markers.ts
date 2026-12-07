import { DEFAULT_CONFLICT_MARKER_SIZE, hasConflictMarkers } from '../../shared/conflict-text'
import { readWorkingFile } from './file-contents'
import { readGitOutput, type GitRepository } from './run-git'

/** Each path's conflict-marker-size attribute, or git's default when it is unset. */
export async function readConflictMarkerSizes(
    repository: GitRepository,
    paths: string[]
): Promise<Map<string, number>> {
    const sizes = new Map<string, number>()
    if (paths.length === 0) return sizes
    const output = await readGitOutput(repository, [
        '--literal-pathspecs',
        'check-attr',
        '-z',
        'conflict-marker-size',
        '--',
        ...paths
    ])
    // -z prints path, attribute and value, each ended by a NUL.
    const fields = output.split('\0')
    for (let i = 0; i + 2 < fields.length; i += 3) {
        const size = Number(fields[i + 2])
        sizes.set(fields[i], Number.isSafeInteger(size) && size > 0 ? size : DEFAULT_CONFLICT_MARKER_SIZE)
    }
    return sizes
}

/** The files among `paths` whose working copy still has a conflict marker line. */
export async function findPathsWithConflictMarkers(
    repository: GitRepository,
    paths: string[]
): Promise<string[]> {
    const sizes = await readConflictMarkerSizes(repository, paths)
    const results = await Promise.all(
        paths.map(async (path) => {
            const contents = await readWorkingFile(repository, path)
            const markerSize = sizes.get(path) ?? DEFAULT_CONFLICT_MARKER_SIZE
            return contents !== null && hasConflictMarkers(contents.toString(), markerSize)
        })
    )
    return paths.filter((_, index) => results[index])
}

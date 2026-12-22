/** The files picked in one file list, and the file a Shift pick starts from. */
export interface FilePick {
    paths: ReadonlySet<string>
    anchor: string | null
}

export interface PickModifiers {
    // Ctrl, or Cmd on macOS: adds the file, or takes a picked file out.
    toggle: boolean
    // Shift: picks every file from the anchor to this one.
    range: boolean
}

/**
 * Picks `path` in a list showing `orderedPaths`. `shownPath` in the result is the file whose diff to show, which is
 * always one of the picked files.
 */
export function pickFile(
    orderedPaths: readonly string[],
    current: FilePick,
    path: string,
    { toggle, range }: PickModifiers
): FilePick & { shownPath: string } {
    if (range && current.anchor !== null && orderedPaths.includes(current.anchor)) {
        const ends = [orderedPaths.indexOf(current.anchor), orderedPaths.indexOf(path)].sort((a, b) => a - b)
        return {
            paths: new Set(orderedPaths.slice(ends[0], ends[1] + 1)),
            anchor: current.anchor,
            shownPath: path
        }
    }
    if (!toggle) return { paths: new Set([path]), anchor: path, shownPath: path }

    const paths = new Set(current.paths)
    // The only picked file stays picked, so there is always a diff to show.
    if (paths.has(path) && paths.size > 1) {
        paths.delete(path)
        const shownPath = orderedPaths.findLast((orderedPath) => paths.has(orderedPath)) as string
        return { paths, anchor: shownPath, shownPath }
    }
    paths.add(path)
    return { paths, anchor: path, shownPath: path }
}

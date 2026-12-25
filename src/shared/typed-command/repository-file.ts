/**
 * The path of a file a command line names, as git takes it, when the file is inside the repository. Null when it is
 * outside, in .git, or in a place that only the shell knows, such as $OUT.
 */
export function repositoryFileOf(typedPath: string): string | null {
    const path = typedPath.replaceAll('\\', '/')
    const isElsewhere = path === '' || /^([/~]|[A-Za-z]:)|(^|\/)(\.\.|\.git)(\/|$)|\$|`/.test(path)
    return isElsewhere ? null : path
}

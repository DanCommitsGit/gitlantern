import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A GIT_SEQUENCE_EDITOR that changes the list of a rebase in `repositoryPath` with a sed script, in GNU sed and in
 * the BSD sed of macOS.
 */
export function sedTodoEditor(repositoryPath: string, sedScript: string): string {
    // BSD sed reads the text of `a` and `i` only from the line after a backslash, and needs a suffix after `-i`.
    const portableScript = sedScript.replace(/^(\d+|\$)([ai]) /, '$1$2\\\n')
    writeFileSync(join(repositoryPath, '.git', 'todo.sed'), `${portableScript}\n`)
    return 'sed -i.bak -f .git/todo.sed'
}

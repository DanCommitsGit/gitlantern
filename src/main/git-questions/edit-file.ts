import { readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { basename, sep } from 'node:path'
import { reportGitWarning } from '../git/git-reports'
import { runGit, type GitRepository } from '../git/run-git'
import type { AskUser } from './asker'
import { purposeOf, readEditedText, type CommentStyle } from './edited-text'

const MAX_FILE_BYTES = 4 * 1024 * 1024

export interface EditableFiles {
    // Any file in these folders may be edited, and these files.
    folders: string[]
    files: string[]
}

/** Has the user edit the file at `path`, and resolves false when git is to be told the editor failed. */
export type EditFile = (path: string, askUser: AskUser, signal: AbortSignal) => Promise<boolean>

async function comparablePath(path: string): Promise<string | null> {
    try {
        const real = await realpath(path)
        return process.platform === 'win32' ? real.toLowerCase() : real
    } catch {
        return null
    }
}

async function isEditable(path: string, { folders, files }: EditableFiles): Promise<boolean> {
    const target = await comparablePath(path)
    if (target === null) return false
    const [realFolders, realFiles] = await Promise.all([
        Promise.all(folders.map(comparablePath)),
        Promise.all(files.map(comparablePath))
    ])
    return (
        realFiles.includes(target) ||
        realFolders.some((folder) => folder !== null && target.startsWith(`${folder}${sep}`))
    )
}

export async function readCommentStyle(
    repository: GitRepository,
    options: string[],
    cleanupOption: string | null
): Promise<CommentStyle> {
    const read = async (pattern: string): Promise<string | null> => {
        const result = await runGit({
            ...repository,
            gitArguments: [...options, 'config', '--get-regexp', pattern]
        })
        // The last value wins.
        const line = result.stdout.toString().trimEnd().split('\n').at(-1) ?? ''
        const space = line.indexOf(' ')
        return space === -1 ? null : line.slice(space + 1)
    }
    const [prefix, cleanup] = await Promise.all([
        read('^core\\.comment(char|string)$'),
        read('^commit\\.cleanup$')
    ])
    return { prefix: prefix || '#', cleanupSetting: cleanup, cleanupOption }
}

/** Edits only the files git may ask to have edited, which `editableFiles` names when git asks. */
export function createEditFile(
    editableFiles: () => Promise<EditableFiles>,
    commentStyle: () => Promise<CommentStyle>
): EditFile {
    return async (path, askUser, signal) => {
        if (!(await isEditable(path, await editableFiles()))) {
            reportGitWarning('git asked to edit a file outside its folders')
            return false
        }
        if ((await stat(path)).size > MAX_FILE_BYTES) {
            reportGitWarning('git asked to edit a file that is too large')
            return false
        }
        const fileName = basename(path)
        const purpose = purposeOf(fileName)
        const contents = await readFile(path)
        const { shown, commentPrefix, contentsOf } = readEditedText(contents, purpose, await commentStyle())
        const question = {
            kind: 'edit-file' as const,
            purpose,
            fileName,
            text: shown,
            commentPrefix,
            isRetry: false
        }
        const answer = await askUser(question, signal)
        if (signal.aborted || answer?.text === undefined) return false
        // An unchanged file stays as git wrote it, so git can tell that a template wasn't edited.
        if (answer.text !== shown) await writeFile(path, contentsOf(answer.text))
        return true
    }
}

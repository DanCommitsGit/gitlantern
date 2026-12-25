// Turns a file git wants edited into the text to show, and the edited text back into the file.
import { isUtf8 } from 'node:buffer'
import type { EditPurpose } from '../../shared/git-questions'

const PURPOSES: Record<string, EditPurpose> = {
    COMMIT_EDITMSG: 'commit-message',
    MERGE_MSG: 'merge-message',
    TAG_EDITMSG: 'tag-message',
    NOTES_EDITMSG: 'note',
    EDIT_DESCRIPTION: 'branch-description',
    'git-rebase-todo': 'rebase-list',
    'addp-hunk-edit.diff': 'hunk'
}

// git cleans these up afterwards, so its comment lines can be left out.
const MESSAGES: EditPurpose[] = [
    'commit-message',
    'merge-message',
    'tag-message',
    'note',
    'branch-description'
]

export function purposeOf(fileName: string): EditPurpose {
    return PURPOSES[fileName] ?? 'other'
}

export interface CommentStyle {
    // core.commentChar or core.commentString, or `auto`.
    prefix: string
    // commit.cleanup, or null when unset.
    cleanupSetting: string | null
    // The --cleanup of the command, or null.
    cleanupOption: string | null
}

// The cleanup modes that keep comment lines. With `scissors` that is the lines above the scissors line.
const KEEPING_CLEANUPS = ['verbatim', 'whitespace', 'scissors']

// Commits and merges follow commit.cleanup, tags only --cleanup, and notes and descriptions neither.
function cleanupOf(purpose: EditPurpose, { cleanupSetting, cleanupOption }: CommentStyle): string | null {
    if (purpose === 'commit-message' || purpose === 'merge-message') return cleanupOption ?? cleanupSetting
    return purpose === 'tag-message' ? cleanupOption : null
}

function commentPrefixIn(lines: string[], prefix: string): string {
    if (prefix !== 'auto') return prefix
    // git's comments end the file, and it picked a character no line of the message starts with.
    const last = lines.findLast((line) => line !== '')
    return last !== undefined && /^[^\p{L}\p{N}\s]/u.test(last) ? last[0] : '#'
}

function withoutComments(lines: string[], prefix: string, keepsAllAboveScissors: boolean): string[] {
    const isScissors = (line: string): boolean =>
        line.startsWith(`${prefix} `) && /^ -+ >8 -+$/.test(line.slice(prefix.length))
    const scissors = lines.findIndex(isScissors)
    const above = scissors === -1 ? lines : lines.slice(0, scissors)
    if (scissors !== -1 && keepsAllAboveScissors) return above
    return above.filter((line) => !line.startsWith(prefix))
}

export interface EditedText {
    shown: string
    // The prefix of the lines git drops from the edited text, or null when it keeps them.
    commentPrefix: string | null
    /** The file's new contents, with the line endings and encoding it had. */
    contentsOf(edited: string): Buffer
}

export function readEditedText(contents: Buffer, purpose: EditPurpose, style: CommentStyle): EditedText {
    // latin1 keeps every byte of a file in another encoding.
    const encoding = isUtf8(contents) ? 'utf8' : 'latin1'
    const original = contents.toString(encoding).split('\n')
    if (original.at(-1) === '') original.pop()
    const carriageReturns = new Map<string, boolean>()
    const lines = original.map((line) => {
        const isCrlf = line.endsWith('\r')
        const text = isCrlf ? line.slice(0, -1) : line
        carriageReturns.set(text, isCrlf)
        return text
    })
    // A new line ends as most lines do. A hunk's headers and comments end with `\n` whatever the file's lines do.
    const hunkStart = purpose === 'hunk' ? lines.findIndex((line) => line.startsWith('@@')) + 1 : 0
    const counted = original.slice(hunkStart).filter((line) => purpose !== 'hunk' || !line.startsWith('#'))
    const isMostlyCrlf = counted.filter((line) => line.endsWith('\r')).length * 2 > counted.length
    const isMessage = MESSAGES.includes(purpose)
    const prefix = commentPrefixIn(lines, style.prefix)
    const cleanup = cleanupOf(purpose, style)
    const shown = isMessage
        ? withoutComments(lines, prefix, cleanup === 'scissors')
              .join('\n')
              .replace(/\n+$/, '')
        : lines.map((line) => `${line}\n`).join('')

    return {
        shown,
        commentPrefix: isMessage && !KEEPING_CLEANUPS.includes(cleanup ?? '') ? prefix : null,
        contentsOf(edited) {
            const text = isMessage && edited !== '' && !edited.endsWith('\n') ? `${edited}\n` : edited
            // A hunk of a CRLF file mixes both endings, so each line keeps its own.
            const restored = text
                .split('\n')
                .map((line, index, all) =>
                    index < all.length - 1 && (carriageReturns.get(line) ?? isMostlyCrlf) ? `${line}\r` : line
                )
                .join('\n')
            return Buffer.from(restored, encoding)
        }
    }
}

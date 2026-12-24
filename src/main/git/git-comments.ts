// What git adds to a waiting message as comments, and how to commit the message without that and keep every other
// line, such as a title starting with "#".

/** Settings that keep a message's lines starting with the comment character and add no status text. */
export const KEEP_COMMENT_LINES_SETTINGS = ['-c', 'commit.cleanup=whitespace', '-c', 'commit.status=false']

// These patterns assume core.commentChar has no letters or digits.
const CONFLICT_NOTE = /\n([^\p{L}\p{N}\s]+) Conflicts:\n(\1\t.*\n?)*\s*$/u

// With commit.cleanup=scissors, the list of conflicted files is below a line that cuts the message off.
const SCISSORS_NOTE = /\n([^\p{L}\p{N}\s]+) -+ >8 -+\n(\1.*\n?)*\s*$/u

// The heading of the message git writes for squash and fixup lines: two comments and an empty line.
const SQUASH_HEADING = /^([^\p{L}\p{N}\s]+) .*\n\1 .*\n\n/u

function withoutLinesStarting(message: string, prefix: string): string {
    return message
        .split('\n')
        .filter((line) => !line.startsWith(prefix))
        .join('\n')
}

/**
 * `message` without the comments git added to it. With `isSquashing`, for a rebase in the middle of squash or fixup
 * lines, the message git writes for a squash loses every comment line.
 */
export function withoutGitComments(message: string, isSquashing = false): string {
    const commentPrefix = isSquashing ? SQUASH_HEADING.exec(message)?.[1] : undefined
    if (commentPrefix !== undefined) return withoutLinesStarting(message, commentPrefix)
    return message.replace(SCISSORS_NOTE, '').replace(CONFLICT_NOTE, '')
}

// The title git gives a merge of tags, which comes with their messages and, as comments, their signatures.
const TAG_MERGE_TITLE = /^Merge .*\btags? '/

/** A stopped merge's `message` without git's comments. A merge of tags loses every comment line. */
export function withoutMergeComments(message: string): string {
    if (!TAG_MERGE_TITLE.test(message)) return withoutGitComments(message)
    const commentPrefix = (SCISSORS_NOTE.exec(message) ?? CONFLICT_NOTE.exec(message))?.[1] ?? '#'
    return withoutLinesStarting(withoutGitComments(message), commentPrefix)
}

/**
 * The editor for continuing a rebase without GitLantern's list: takes every comment line out of a squash message, which
 * KEEP_COMMENT_LINES_SETTINGS would commit, and leaves every other message. Git runs it with its shell, as it does
 * MESSAGE_EDITOR.
 */
export const SQUASH_COMMENTS_EDITOR = `remove_squash_comments() {
    git_folder=\${1%/*}
    git_folder=\${git_folder%/rebase-merge}
    [ -f "$git_folder/rebase-merge/current-fixups" ] || return 0
    { IFS= read -r first && IFS= read -r second && IFS= read -r third; } < "$1" || return 0
    mark=\${first%% *}
    case $mark in ""|*[a-zA-Z0-9]*) return 0 ;; esac
    case $second in "$mark "*) ;; *) return 0 ;; esac
    [ -z "$third" ] || return 0
    kept=
    while IFS= read -r line || [ -n "$line" ]; do
        case $line in "$mark"*) ;; *) kept="$kept$line
" ;; esac
    done < "$1"
    printf '%s' "$kept" > "$1"
}
remove_squash_comments`

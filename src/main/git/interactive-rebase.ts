import type { CommandRecord } from '../../shared/command-record'
import { runAction } from './run-action'
import type { GitRepository } from './run-git'

// Git runs this with its shell as `sh -c '<script> "$@"' <script> <todo file>`. Only shell builtins, because the shell
// that comes with git may have no other programs on PATH.
const TODO_EDITOR = `edit_todo() {
    todo=
    found=
    while IFS= read -r line || [ -n "$line" ]; do
        case $line in
            "pick $GITLANTERN_DROPPED_COMMIT "* | "pick $GITLANTERN_DROPPED_COMMIT")
                line="drop \${line#pick }"
                found=yes
                ;;
            "merge -C "*)
                merge=\${line#merge -C }
                for change in $GITLANTERN_HAND_CHANGES; do
                    case $change in "\${merge%% *}:"*)
                        change=\${change#*:}
                        line="$line
\${change%:*} \${change#*:}"
                        ;;
                    esac
                done
                ;;
            "update-ref "*)
                case "
$GITLANTERN_KEPT_REFS
" in *"
\${line#update-ref }
"*) continue ;; esac
                ;;
        esac
        todo="$todo$line
"
    done < "$1"
    [ -n "$found" ] && printf %s "$todo" > "$1"
}
edit_todo`

/**
 * Rebases the commits after `parentHash`, or all of them when it is null, without `droppedHash`. Branches in `keptRefs`
 * stay where they are even with `movesOtherBranches`.
 */
export async function rebaseWithout(
    repository: GitRepository,
    {
        droppedHash,
        parentHash,
        hasMerge,
        movesOtherBranches,
        keptRefs,
        handChanges,
        typedArguments
    }: {
        droppedHash: string
        parentHash: string | null
        hasMerge: boolean
        movesOtherBranches: boolean
        keptRefs: string[]
        // Commits of hand changes to bring back after git makes a merge again.
        handChanges: { mergeHash: string; command: 'fixup' | 'pick'; commitHash: string }[]
        typedArguments: string[]
    }
): Promise<CommandRecord> {
    return runAction(
        repository,
        {
            typedArguments,
            gitArguments: [
                '-c',
                'core.abbrev=no',
                '-c',
                'rebase.abbreviateCommands=false',
                'rebase',
                '-i',
                '--autostash',
                '--empty=drop',
                '--no-autosquash',
                hasMerge ? '--rebase-merges=no-rebase-cousins' : '--no-rebase-merges',
                movesOtherBranches ? '--update-refs' : '--no-update-refs',
                parentHash ?? '--root'
            ],
            differsFromTyped: true
        },
        {
            environment: {
                GIT_EDITOR: 'true',
                GIT_SEQUENCE_EDITOR: TODO_EDITOR,
                GITLANTERN_DROPPED_COMMIT: droppedHash,
                GITLANTERN_KEPT_REFS: keptRefs.join('\n'),
                // shortcut: Windows allows 32,767 characters, about 360 merges. Past that, pass them in a file.
                GITLANTERN_HAND_CHANGES: handChanges
                    .map(({ mergeHash, command, commitHash }) => `${mergeHash}:${command}:${commitHash}`)
                    .join(' ')
            }
        }
    )
}

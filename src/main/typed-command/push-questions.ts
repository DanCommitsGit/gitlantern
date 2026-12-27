// The questions for a typed line's pushes.
import { commandEffect } from '../../shared/typed-command/command-effect'
import { commandLoss, remoteName } from '../../shared/typed-command/command-loss'
import type { CommandQuestion } from '../../shared/typed-command/command-question'
import type { CommandSituation } from '../../shared/typed-command/command-situation'
import { isDryRunPush, readPushWords } from '../../shared/typed-command/push-words'
import type { PushCheck, PushedRefs } from './push-check'
import { argumentsOf, type LineGitCommand } from './typed-line'

export interface PushQuestionsInput {
    commands: LineGitCommand[]
    situation: CommandSituation
    // The line is one git command with no shell syntax, so only the push runs.
    isWholeLine: boolean
    hasSubmodules: boolean
    // Whether a remote's settings can make a plain push force or delete.
    hasPushingSettings: () => Promise<boolean>
    check: (gitArguments: string[]) => Promise<PushCheck>
}

/** The question to ask before a push, or null when it overwrites and deletes nothing. */
export function questionForPush({ overwritten, deleted, remote }: PushedRefs): CommandQuestion | null {
    if (overwritten.length === 0 && deleted.length === 0) return null
    const where = remote ?? 'the remote'
    const overwrite = overwritten.length > 0 ? `Overwrite ${overwritten.join(', ')}` : null
    const remove = deleted.length > 0 ? `${overwrite ? 'delete' : 'Delete'} ${deleted.join(', ')}` : null
    return {
        title: `${[overwrite, remove].filter(Boolean).join(' and ')} on ${where}?`,
        detail: overwrite
            ? `Commits that only ${where} has are lost there. Undo can't bring them back.`
            : `Undo can't bring back what a push deletes on ${where}.`,
        confirmLabel: overwrite ? 'Force push' : 'Delete'
    }
}

function uncheckedQuestion(
    { subcommandArguments, isFromXargs }: LineGitCommand,
    situation: CommandSituation,
    reason: string | null
): CommandQuestion {
    // xargs can add the remote's name.
    const fallback = isFromXargs ? null : situation.pushRemote
    const remote = remoteName(readPushWords(subcommandArguments).remote ?? fallback)
    return {
        title: `Push to ${remote} without checking?`,
        detail: `GitLantern couldn't check what this push would overwrite or delete on ${remote}. Undo can't bring that back.`,
        confirmLabel: 'Push anyway',
        ...(reason !== null && { reason })
    }
}

function sendsSomething({ isShellAlias, subcommand, subcommandArguments }: LineGitCommand): boolean {
    if (isShellAlias || subcommand !== 'push' || isDryRunPush(subcommandArguments)) return false
    return !subcommandArguments.includes('--help') && !subcommandArguments.includes('-h')
}

/** One question for each push of the line that needs one, in the order of the line. */
export async function pushQuestions({
    commands,
    situation,
    isWholeLine,
    hasSubmodules,
    hasPushingSettings,
    check
}: PushQuestionsInput): Promise<CommandQuestion[]> {
    const pushes = commands.filter(sendsSomething)
    if (pushes.length === 0) return []
    const hasSettings = await hasPushingSettings()
    const questions: CommandQuestion[] = []
    for (const push of pushes) {
        // What the words of the push alone say it loses.
        const stated = commandLoss(push, situation)
        if (push.hasUnknownWord) {
            questions.push(stated ?? uncheckedQuestion(push, situation, null))
            continue
        }
        if (!hasSettings && !commandEffect(push, situation).needsPushCheck) continue

        const checked = await check(argumentsOf(push))
        if (!checked.isAnswered) {
            questions.push(stated ?? uncheckedQuestion(push, situation, checked.reason))
            continue
        }
        // A + refspec also forces the submodules that the push sends, which the check doesn't list.
        const forcesSubmodules =
            hasSubmodules && push.subcommandArguments.some((word) => word.startsWith('+'))
        // Shell lines can change what a push loses, so git's "nothing" isn't trusted.
        const question = questionForPush(checked) ?? (isWholeLine && !forcesSubmodules ? null : stated)
        if (question !== null) questions.push(question)
    }
    return questions
}

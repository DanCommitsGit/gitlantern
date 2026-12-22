import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AdministratorCommand, RunAsAdministrator } from '../administrator/administrator'
import { formatCommand, type GitAction } from '../../shared/git-actions'
import type { CommandRecord } from '../../shared/command-record'
import type { GitConfigOperation, GitConfigSaveResult } from '../../shared/git-config'
import { hasHiddenCredentials } from '../../shared/git-config-keys'
import { configChangeAction, valuesOf } from './config-actions'
import { hideSecrets, withoutSecrets } from './hide-secrets'
import { runAction } from './run-action'
import { runGit, type Git } from './run-git'

/** What the log says for a `git config` command, whose values can be secrets. */
export const CONFIG_LOG_DESCRIPTION = 'git config'

/** A change to the system file or to a file it includes. */
export interface SystemConfigChange {
    file: string
    /** What you'd type to name the file: `['--system']`, or `['--file', path]`. */
    typedScopeOption: string[]
    name: string
    operation: GitConfigOperation
}

export function secretsOf({ name, operation }: { name: string; operation: GitConfigOperation }): string[] {
    return valuesOf(operation).filter((value) => hasHiddenCredentials(name, value))
}

function actionOf(change: SystemConfigChange, file = change.file): GitAction {
    return configChangeAction(['--file', file], change.name, change.operation, change.typedScopeOption)
}

/** The file's contents, or null when there is no file. */
async function readIfPresent(file: string): Promise<Buffer | null> {
    try {
        return await readFile(file)
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
    }
}

interface Rehearsal {
    /** What each file holds after the first `n` changes, for `n` from none to all of them. */
    states: Map<string, Buffer | null>[]
    refusal: { failedChangeIndex: number; message: string } | null
}

/** Makes the changes on copies of the files, so a change git refuses is found before anything is written. */
async function rehearse(git: Git, changes: SystemConfigChange[]): Promise<Rehearsal> {
    const folder = await mkdtemp(join(tmpdir(), 'gitlantern-config-'))
    try {
        const copies = new Map<string, string>()
        let state = new Map<string, Buffer | null>()
        for (const { file } of changes) {
            if (copies.has(file)) continue
            const copy = join(folder, String(copies.size)).replaceAll('\\', '/')
            copies.set(file, copy)
            const contents = await readIfPresent(file)
            state.set(file, contents)
            if (contents !== null) await writeFile(copy, contents)
        }
        const states = [state]
        for (const [index, change] of changes.entries()) {
            const copy = copies.get(change.file)!
            const result = await runGit({
                ...git,
                gitArguments: actionOf(change, copy).gitArguments,
                logDescription: CONFIG_LOG_DESCRIPTION
            })
            if (result.exitCode !== 0) {
                const output = result.stderr.toString().trim().replaceAll(copy, change.file)
                return {
                    states,
                    refusal: { failedChangeIndex: index, message: hideSecrets(output, secretsOf(change)) }
                }
            }
            state = new Map(state).set(change.file, await readIfPresent(copy))
            states.push(state)
        }
        return { states, refusal: null }
    } finally {
        await rm(folder, { recursive: true, force: true, maxRetries: 5 })
    }
}

/** How many of the changes the files now hold, counting from the first. */
async function appliedCount(states: Rehearsal['states']): Promise<number> {
    for (let count = states.length - 1; count > 0; count--) {
        const matches = await Promise.all(
            [...states[count]].map(async ([file, expected]) => {
                const actual = await readIfPresent(file)
                return actual === null || expected === null ? actual === expected : actual.equals(expected)
            })
        )
        if (matches.every(Boolean)) return count
    }
    return 0
}

function administratorCommand(program: string, change: SystemConfigChange): AdministratorCommand {
    return {
        program,
        arguments: ['-c', 'safe.bareRepository=explicit', ...actionOf(change).gitArguments]
    }
}

function administratorRecord(
    command: AdministratorCommand,
    change: SystemConfigChange,
    exitCode: number,
    output: string
): CommandRecord {
    const action = actionOf(change)
    const isWindows = process.platform === 'win32'
    return withoutSecrets(
        {
            typedCommand: `${isWindows ? '' : 'sudo '}${formatCommand(action.typedArguments)}`,
            ranCommand: formatCommand(action.gitArguments),
            exactCommand: formatCommand(command.arguments),
            differsFromTyped: action.differsFromTyped === true,
            exitCode,
            output,
            finishedAt: Date.now(),
            ...(isWindows && { ranAsAdministrator: true as const })
        },
        secretsOf(change)
    )
}

/**
 * Makes the changes in order, stopping at the first that fails. Changes are made directly until git is denied
 * permission, and the rest run with `administratorGit` after one administrator prompt.
 */
export async function saveSystemConfig({
    git,
    administratorGit,
    changes,
    runAsAdministrator
}: {
    git: Git
    administratorGit: string
    changes: SystemConfigChange[]
    runAsAdministrator: RunAsAdministrator
}): Promise<GitConfigSaveResult> {
    const { states, refusal } = await rehearse(git, changes)
    if (refusal !== null) return { outcome: 'failed', records: [], ...refusal }

    const records: CommandRecord[] = []
    let firstDenied = 0
    for (; firstDenied < changes.length; firstDenied++) {
        const change = changes[firstDenied]
        const record = withoutSecrets(
            await runAction(git, actionOf(change), {
                // The message is matched below, and git translates it.
                environment: { LC_ALL: 'C' },
                logDescription: CONFIG_LOG_DESCRIPTION
            }),
            secretsOf(change)
        )
        // A lock file another program left behind also stops git, and an administrator wouldn't help with that.
        if (record.exitCode !== 0 && /permission denied/i.test(record.output)) break
        records.push(record)
        if (record.exitCode !== 0) {
            return { outcome: 'failed', records, failedChangeIndex: firstDenied, message: record.output }
        }
    }
    if (firstDenied === changes.length) return { outcome: 'saved', records }

    const remaining = changes.slice(firstDenied)
    const commands = remaining.map((change) => administratorCommand(administratorGit, change))
    const result = await runAsAdministrator(commands)
    if (result.kind === 'declined' || result.kind === 'unavailable') return { outcome: result.kind, records }
    if (result.kind === 'refused') {
        return { outcome: 'failed', records, failedChangeIndex: null, message: result.message }
    }
    if (result.exitCode === 0) {
        records.push(...remaining.map((change, index) => administratorRecord(commands[index], change, 0, '')))
        return { outcome: 'saved', records }
    }

    // The whole run has one exit code, so the files tell which change failed.
    const failedChangeIndex = Math.min(Math.max(await appliedCount(states), firstDenied), changes.length - 1)
    for (let index = firstDenied; index <= failedChangeIndex; index++) {
        const isFailed = index === failedChangeIndex
        records.push(
            administratorRecord(
                commands[index - firstDenied],
                changes[index],
                isFailed ? result.exitCode : 0,
                isFailed ? result.output : ''
            )
        )
    }
    return {
        outcome: 'failed',
        records,
        failedChangeIndex,
        message: hideSecrets(result.output, secretsOf(changes[failedChangeIndex]))
    }
}

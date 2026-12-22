import type { ConfigScope, GitConfigEntry } from '../../shared/git-config'

/** A setting as git lists it, before the scope's own file is known. */
export type ConfigListEntry = Omit<GitConfigEntry, 'isIncluded'>
import { runGit, type Git } from './run-git'

const SCOPES = new Set<string>(['system', 'global', 'local', 'worktree', 'command'])

/** The arguments that make git print every setting with the scope and file it came from. */
export const READ_CONFIG_ARGUMENTS = ['config', '--list', '--show-scope', '--show-origin', '-z']

// Each entry is three NUL-terminated fields: scope, origin, then the name and value joined by a newline. A setting
// with no value has no newline.
export function parseConfigList(configOutput: string): ConfigListEntry[] {
    const fields = configOutput.split('\0')
    const entries: ConfigListEntry[] = []

    for (let i = 0; i + 2 < fields.length; i += 3) {
        const [scope, origin, nameAndValue] = [fields[i], fields[i + 1], fields[i + 2]]
        if (!SCOPES.has(scope)) continue
        const newlineIndex = nameAndValue.indexOf('\n')
        entries.push({
            scope: scope as ConfigScope,
            file: origin.startsWith('file:') ? origin.slice('file:'.length) : null,
            name: newlineIndex === -1 ? nameAndValue : nameAndValue.slice(0, newlineIndex),
            value: newlineIndex === -1 ? '' : nameAndValue.slice(newlineIndex + 1),
            ...(newlineIndex === -1 && { hasNoValue: true as const })
        })
    }

    return entries
}

/** Every setting git reads in `repositoryPath`, or the user's and the system's settings when it is undefined. */
export async function readConfigList(git: Git, repositoryPath?: string): Promise<ConfigListEntry[]> {
    const result = await runGit({ ...git, repositoryPath, gitArguments: READ_CONFIG_ARGUMENTS })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return parseConfigList(result.stdout.toString())
}

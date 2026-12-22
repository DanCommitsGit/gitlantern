import type { DocumentedConfigKey } from '../../shared/git-config'
import { configEffectOf } from '../../shared/git-config-effects'
import { runGit, type Git } from './run-git'

// `git help --config` lists these only in the manual's text.
const KEYS_MISSING_FROM_HELP = ['include.path', 'includeIf.<condition>.path']

/** The keys in the output of `git help --config`: one key per line, followed by a closing sentence that isn't a key. */
export function parseDocumentedKeys(helpOutput: string): DocumentedConfigKey[] {
    const names = new Set(
        helpOutput.split('\n').filter((line) => /^[A-Za-z][A-Za-z0-9-]*\.\S+$/.test(line.trim()))
    )
    for (const name of KEYS_MISSING_FROM_HELP) names.add(name)
    return [...names]
        .toSorted((first, second) => first.localeCompare(second))
        .map((name) => ({ name, effect: configEffectOf(name) }))
}

const keysByGit = new Map<string, Promise<DocumentedConfigKey[]>>()

async function listDocumentedKeys(git: Git): Promise<DocumentedConfigKey[]> {
    const result = await runGit({ ...git, gitArguments: ['help', '--config'] })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return parseDocumentedKeys(result.stdout.toString())
}

/** The keys `git help --config` lists. Git is asked once for each git program. */
export function readDocumentedKeys(git: Git): Promise<DocumentedConfigKey[]> {
    let keys = keysByGit.get(git.gitPath)
    if (keys === undefined) {
        keys = listDocumentedKeys(git)
        keysByGit.set(git.gitPath, keys)
        keys.catch(() => keysByGit.delete(git.gitPath))
    }
    return keys
}

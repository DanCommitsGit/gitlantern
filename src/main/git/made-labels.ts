// What the labels a stopped rebase has made so far, and HEAD, have in their history.
import { isAncestor } from './is-ancestor'
import { readGitOutput, type GitRepository } from './run-git'

// Stands for the commit at HEAD among the labels a commit has.
const AT_HEAD = '@head'
// Stands for a commit still waiting to be made, which HEAD will have and no label made so far does.
const WAITING = '@waiting'

export interface MadeLabels {
    // What HEAD has in its history: labels, AT_HEAD and WAITING.
    head: string[]
    // The same for each label the rebase has made, under its name.
    labels: ReadonlyMap<string, string[]>
}

const REWRITTEN = 'refs/rewritten/'

/** What each label made so far, and HEAD, has in its history. Starts two git commands per label. */
export async function readMadeLabels(
    repository: GitRepository,
    headHash: string,
    isWaiting: boolean
): Promise<MadeLabels> {
    const listLabels = async (...options: string[]): Promise<string[]> =>
        (await readGitOutput(repository, ['for-each-ref', ...options, '--format=%(refname)', REWRITTEN]))
            .split('\n')
            .filter((name) => name !== '')
            .map((name) => name.slice(REWRITTEN.length))
    const has = async (commit: string): Promise<string[]> => [
        ...(await listLabels(`--merged=${commit}`)),
        ...((await isAncestor(repository, headHash, commit)) ? [AT_HEAD] : [])
    ]
    const labels = new Map<string, string[]>()
    // One at a time, as a rebase can have hundreds of labels.
    for (const name of await listLabels()) labels.set(name, await has(REWRITTEN + name))
    const head = await has(headHash)
    return { head: isWaiting ? [...head, WAITING] : head, labels }
}

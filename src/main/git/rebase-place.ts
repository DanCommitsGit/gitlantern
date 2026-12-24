import { placeName, type RebaseOnto, type RebasePlace } from '../../shared/rebase-list'
import { runGit, type GitRepository } from './run-git'

const REF_FOLDERS = { branch: 'refs/heads/', remoteBranch: 'refs/remotes/', tag: 'refs/tags/' }

const PLACE_WORDS = { branch: 'branch', remoteBranch: 'branch', tag: 'tag', commit: 'commit' }

// A full ref name, so that nothing else with the same short name can be taken for the place.
export async function readPlaceCommit(
    repository: GitRepository,
    { kind, name }: RebasePlace
): Promise<string | null> {
    const revision = kind === 'commit' ? name : `${REF_FOLDERS[kind]}${name}`
    const { exitCode, stdout } = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '--verify', '--quiet', '--end-of-options', `${revision}^{commit}`]
    })
    return exitCode === 0 ? stdout.toString().trim() : null
}

export async function requirePlaceCommit(repository: GitRepository, place: RebasePlace): Promise<string> {
    const commitHash = await readPlaceCommit(repository, place)
    if (commitHash === null)
        throw new Error(`The ${PLACE_WORDS[place.kind]} ${placeName(place)} doesn't exist`)
    return commitHash
}

export async function requireSamePlace(repository: GitRepository, onto: RebaseOnto): Promise<void> {
    if ((await requirePlaceCommit(repository, onto)) !== onto.commitHash) {
        throw new Error(
            `The ${PLACE_WORDS[onto.kind]} ${placeName(onto)} moved. Press Cancel, then start the interactive rebase again.`
        )
    }
}

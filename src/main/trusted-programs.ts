import { createHash } from 'node:crypto'
import type { RepositoryProgram } from './git/repository-trust'
import type { AppDataStore } from './repository-session'

/** Changes whenever the programs of a repository do. */
export function fingerprintPrograms(programs: RepositoryProgram[]): string {
    return createHash('sha256').update(JSON.stringify(programs)).digest('hex')
}

export function isTrusted(
    store: AppDataStore,
    repositoryPath: string,
    programs: RepositoryProgram[]
): boolean {
    return (
        programs.length === 0 ||
        store.get('trustedPrograms')[repositoryPath] === fingerprintPrograms(programs)
    )
}

export function rememberTrust(
    store: AppDataStore,
    repositoryPath: string,
    programs: RepositoryProgram[]
): void {
    store.set('trustedPrograms', {
        ...store.get('trustedPrograms'),
        [repositoryPath]: fingerprintPrograms(programs)
    })
}

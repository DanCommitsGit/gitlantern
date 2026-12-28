import { describe, expect, it } from 'vitest'
import type { Remote } from '../../shared/repository-types'
import { removedRemoteText } from './remote-text'

function remoteWith(branchNames: string[], trackingBranchNames: string[]): Remote {
    return {
        name: 'backup',
        url: 'https://example.com/repo.git',
        connectionUrl: 'https://example.com/repo.git',
        branches: branchNames.map((name) => ({ name, committedAt: 0 })),
        trackingBranchNames
    }
}

describe('removedRemoteText', () => {
    it('says nothing when no branch depends on the remote', () => {
        expect(removedRemoteText(remoteWith([], []))).toEqual([])
    })

    it('names one remote-tracking branch and one tracking branch', () => {
        expect(removedRemoteText(remoteWith(['backup/main'], ['main']))).toEqual([
            '1 remote-tracking branch (backup/…) will be deleted from this computer.',
            'main will stop tracking backup.'
        ])
    })

    it('counts several remote-tracking branches and lists every tracking branch', () => {
        expect(removedRemoteText(remoteWith(['backup/a', 'backup/b'], ['main', 'fix', 'docs']))).toEqual([
            '2 remote-tracking branches (backup/…) will be deleted from this computer.',
            'main, fix and docs will stop tracking backup.'
        ])
    })
})

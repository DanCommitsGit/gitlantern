import { describe, expect, it } from 'vitest'
import { branchSyncTextOf } from './branch-sync'

describe('branchSyncTextOf', () => {
    it('shows both remotes when the branch pulls from one and pushes to another', () => {
        expect(
            branchSyncTextOf({ upstream: 'origin/main', pullRemote: 'origin', pushRemote: 'forgejo' })
        ).toEqual({ label: 'origin → forgejo', description: 'Pulls from origin/main. Pushes to forgejo.' })
    })

    it('shows nothing when the branch pulls from and pushes to the same remote', () => {
        expect(
            branchSyncTextOf({ upstream: 'origin/main', pullRemote: 'origin', pushRemote: 'origin' })
        ).toBeNull()
    })

    it('shows nothing when either side is missing', () => {
        expect(branchSyncTextOf({ upstream: null, pullRemote: null, pushRemote: 'forgejo' })).toBeNull()
        expect(
            branchSyncTextOf({ upstream: 'origin/main', pullRemote: 'origin', pushRemote: null })
        ).toBeNull()
        expect(branchSyncTextOf({ upstream: 'main', pullRemote: null, pushRemote: 'origin' })).toBeNull()
    })
})

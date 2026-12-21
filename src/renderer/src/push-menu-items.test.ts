import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { pushMenuItems } from './push-menu-items'

function status(overrides: Partial<RepositoryStatus> = {}): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: 'backup/main',
        remotes: ['origin', 'backup', 'mirror'],
        unstaged: [],
        staged: [],
        operation: null,
        ...overrides
    }
}

describe('pushMenuItems', () => {
    it('lists the remote Push goes to first and ticked, then the others', () => {
        const items = pushMenuItems(status(), false, () => {})

        expect(items.map((item) => [item.label, item.isChecked])).toEqual([
            ['Push to backup', true],
            ['Push to origin', false],
            ['Push to mirror', false]
        ])
    })

    it('previews the command each item runs', () => {
        const [upstreamItem, otherItem] = pushMenuItems(status(), false, () => {})

        expect(upstreamItem.preview?.typedCommand).toBe('git push --follow-tags')
        expect(otherItem.preview?.typedCommand).toBe('git push --follow-tags origin main')
        expect(otherItem.preview?.explanation).toContain('Pull and Push keep using backup/main')
    })

    it('puts the remote publishing would use first when the branch has no upstream', () => {
        const items = pushMenuItems(
            status({ upstream: null, remotes: ['backup', 'origin'] }),
            false,
            () => {}
        )

        expect(items.map((item) => item.label)).toEqual(['Push to origin', 'Push to backup'])
        expect(items[1].preview?.typedCommand).toBe('git push --follow-tags -u backup main')
    })

    it('passes the remote of the chosen item', () => {
        const chosen: string[] = []

        pushMenuItems(status(), false, (remote) => chosen.push(remote))[1].onSelect?.()

        expect(chosen).toEqual(['origin'])
    })

    it('disables every item while a push can not start', () => {
        expect(pushMenuItems(status(), true, () => {}).every((item) => item.disabled)).toBe(true)
    })

    it('has no items when there is nothing to choose between', () => {
        expect(
            pushMenuItems(status({ remotes: ['origin'], upstream: 'origin/main' }), false, () => {})
        ).toEqual([])
        expect(pushMenuItems(status({ upstream: null, hasCommits: false }), false, () => {})).toEqual([])
    })
})

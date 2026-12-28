import { describe, expect, it, vi } from 'vitest'
import type { Branch, Remote } from '../../shared/repository-types'
import { branchSyncMenuItems, pullFromMenuItems, pushRemoteMenuItems } from './branch-sync-menu'

function remote(name: string, branchNames: string[]): Remote {
    return {
        name,
        url: `https://example.com/${name}.git`,
        connectionUrl: `https://example.com/${name}.git`,
        branches: branchNames.map((branchName) => ({ name: `${name}/${branchName}`, committedAt: 0 })),
        trackingBranchNames: []
    }
}

const branch: Branch = {
    name: 'main',
    ahead: 0,
    behind: 0,
    committedAt: 0,
    upstream: 'origin/main',
    pullRemote: 'origin',
    pushRemote: 'forgejo'
}

describe('pullFromMenuItems', () => {
    const remotes = [
        remote('origin', ['main', 'fix']),
        remote('forgejo', ['main']),
        remote('backup', ['fix'])
    ]

    it('lists the remotes that have a branch of the same name, with a tick on the upstream', () => {
        const items = pullFromMenuItems('main', 'origin/main', remotes, () => {})

        expect(items.map((item) => [item.label, item.isChecked, item.preview?.typedCommand])).toEqual([
            ['origin/main', true, 'git branch --set-upstream-to=origin/main main'],
            ['forgejo/main', false, 'git branch --set-upstream-to=forgejo/main main']
        ])
    })

    it('sets the upstream when another remote branch is chosen, and does nothing for the ticked one', () => {
        const onSetUpstream = vi.fn()
        const [current, other] = pullFromMenuItems('main', 'origin/main', remotes, onSetUpstream)

        current.onSelect?.()
        expect(onSetUpstream).not.toHaveBeenCalled()
        other.onSelect?.()
        expect(onSetUpstream).toHaveBeenCalledWith('main', 'forgejo/main')
    })

    it('lists nothing when no remote has the branch', () => {
        expect(pullFromMenuItems('new', null, remotes, () => {})).toEqual([])
    })
})

describe('pushRemoteMenuItems', () => {
    it('lists every remote with a tick on the one a plain push goes to', () => {
        const items = pushRemoteMenuItems('main', ['origin', 'forgejo'], 'forgejo', () => {})

        expect(items.map((item) => [item.label, item.isChecked, item.preview?.typedCommand])).toEqual([
            ['origin', false, 'git config branch.main.pushRemote origin'],
            ['forgejo', true, 'git config branch.main.pushRemote forgejo']
        ])
    })

    it('sets the push remote of the branch when another remote is chosen, and does nothing for the ticked one', () => {
        const onSetPushRemote = vi.fn()
        const [other, current] = pushRemoteMenuItems(
            'main',
            ['origin', 'forgejo'],
            'forgejo',
            onSetPushRemote
        )

        current.onSelect?.()
        expect(onSetPushRemote).not.toHaveBeenCalled()
        other.onSelect?.()
        expect(onSetPushRemote).toHaveBeenCalledWith('main', 'origin')
    })
})

describe('branchSyncMenuItems', () => {
    const menu = {
        branches: [branch],
        remotes: [remote('origin', ['main']), remote('forgejo', [])],
        onSetUpstream: () => {},
        onSetPushRemote: () => {},
        onOpenGitSetting: () => {}
    }

    it('has a Pull from and a Push to submenu, built from the branch', () => {
        const [pullFrom, pushTo] = branchSyncMenuItems('main', menu)

        expect(pullFrom.submenu?.map((item) => item.label)).toEqual(['origin/main'])
        expect(pushTo.submenu?.map((item) => [item.label, item.isChecked])).toEqual([
            ['origin', false],
            ['forgejo', true],
            ['Push remote for all branches…', false]
        ])
    })

    it('opens the setting for all branches from the last item of Push to', () => {
        const onOpenGitSetting = vi.fn()
        const [, pushTo] = branchSyncMenuItems('main', { ...menu, onOpenGitSetting })
        const last = pushTo.submenu?.at(-1)

        expect(last).toMatchObject({ label: 'Push remote for all branches…', startsGroup: true })
        last?.onSelect?.()
        expect(onOpenGitSetting).toHaveBeenCalledWith('remote.pushDefault')
    })

    it('leaves that item out with one remote', () => {
        const [, pushTo] = branchSyncMenuItems('main', { ...menu, remotes: [remote('origin', ['main'])] })

        expect(pushTo.submenu?.map((item) => item.label)).toEqual(['origin'])
    })

    it('greys out Pull from when no remote has a branch of that name', () => {
        const [pullFrom, pushTo] = branchSyncMenuItems('main', {
            ...menu,
            remotes: [remote('origin', ['fix']), remote('forgejo', [])]
        })

        expect(pullFrom.disabled).toBe(true)
        expect(pushTo.disabled).toBe(false)
    })

    it('has nothing for a branch that is not listed', () => {
        expect(branchSyncMenuItems('gone', menu)).toEqual([])
    })
})

import { describe, expect, it } from 'vitest'
import {
    addRemoteAction,
    applyPatchAction,
    editRemoteActions,
    formatCommand,
    setConfigAction,
    setUpstreamAction,
    unsetConfigAction
} from './git-actions'

describe('applyPatchAction', () => {
    it('sends the patch through stdin and shows the command without it', () => {
        const action = applyPatchAction('stage', 'patch text')
        expect(action.stdin).toBe('patch text')
        expect(formatCommand(action.typedArguments)).toBe('git apply --cached')
        expect(formatCommand(action.gitArguments)).toBe('git apply --cached --whitespace=nowarn -')
        expect(action.differsFromTyped).toBe(true)
    })

    it('reverses the patch to unstage or restore', () => {
        expect(applyPatchAction('unstage', '').gitArguments).toEqual([
            'apply',
            '--cached',
            '-R',
            '--whitespace=nowarn',
            '-'
        ])
        expect(applyPatchAction('restore', '').gitArguments).toEqual([
            'apply',
            '-R',
            '--whitespace=nowarn',
            '-'
        ])
    })
})

describe('formatCommand', () => {
    it('hides credentials written into a URL', () => {
        const action = addRemoteAction('origin', 'https://name:token@example.com/repo.git')
        expect(formatCommand(action.typedArguments)).toBe(
            'git remote add origin https://***@example.com/repo.git'
        )
        expect(formatCommand(action.gitArguments)).not.toContain('token')
    })
})

describe('editRemoteActions', () => {
    const remote = { name: 'origin', url: 'https://example.com/old.git' }

    it('renames before changing the URL, so set-url names the remote by its new name', () => {
        expect(
            editRemoteActions(remote, 'upstream', 'https://example.com/new.git').map((action) =>
                formatCommand(action.typedArguments)
            )
        ).toEqual([
            'git remote rename origin upstream',
            'git remote set-url upstream https://example.com/new.git'
        ])
    })

    it('leaves out what stays the same', () => {
        expect(editRemoteActions(remote, 'origin', remote.url)).toEqual([])
        expect(editRemoteActions(remote, 'upstream', remote.url)).toHaveLength(1)
    })
})

describe('config and upstream actions', () => {
    it('writes and removes a setting, keeping the name from being read as an option', () => {
        expect(setConfigAction('remote.pushDefault', 'origin').gitArguments).toEqual([
            'config',
            '--',
            'remote.pushDefault',
            'origin'
        ])
        expect(formatCommand(unsetConfigAction('remote.pushDefault').typedArguments)).toBe(
            'git config --unset remote.pushDefault'
        )
    })

    it('sets the upstream of a branch by name', () => {
        const action = setUpstreamAction('fix', 'origin/fix')

        expect(formatCommand(action.typedArguments)).toBe('git branch --set-upstream-to=origin/fix fix')
        expect(action.gitArguments).toEqual([
            'branch',
            '--set-upstream-to=origin/fix',
            '--end-of-options',
            'fix'
        ])
    })
})

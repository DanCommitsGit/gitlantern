import { describe, expect, it } from 'vitest'
import {
    requireGitQuestionAnswer,
    requireTypedCommandOptions,
    requireTypedCommandText,
    requireTypedLogQuery,
    requireBoolean,
    requireBranchJoinRequest,
    requireBranchAtRequest,
    requireCommitMessage,
    requireCommitReplay,
    requireRewriteKind,
    requireRebaseListFrom,
    requireRemainingCommitsRequest,
    requireNamedPlace,
    requireRebaseRequest,
    requireRewriteRequest,
    requireResetRequest,
    requireCommitHash,
    requireCount,
    requireFileChange,
    requireFileSource,
    requireGitConfigChange,
    requireGitConfigChanges,
    requireLogScope,
    requireNonEmptyStrings,
    requireNonEmptyString,
    requirePatchRequest,
    requireSeverity,
    requireString,
    requireSwitchTarget,
    requireRemoteName,
    requireRemoteUrl,
    requireTagName,
    requireStashReference,
    requireTagRequest
} from './ipc-validation'

describe('IPC validation', () => {
    it('accepts valid values', () => {
        expect(requireString('a')).toBe('a')
        expect(requireBoolean(false)).toBe(false)
        expect(requireNonEmptyStrings(['a', 'b'])).toEqual(['a', 'b'])
        expect(requireCount(0)).toBe(0)
        expect(requireCommitHash('a'.repeat(40))).toBe('a'.repeat(40))
        expect(requireCommitReplay('revert')).toBe('revert')
        expect(requireLogScope('first-parent')).toBe('first-parent')
        expect(requireSeverity('warning')).toBe('warning')
        expect(requireNonEmptyString('a')).toBe('a')
        expect(requireRemoteName('upstream')).toBe('upstream')
        expect(requireRemoteUrl('C:\\repos\\site.git')).toBe('C:\\repos\\site.git')
        expect(requireFileChange({ path: 'a', status: 'R', originalPath: 'b' })).toEqual({
            path: 'a',
            status: 'R',
            originalPath: 'b'
        })
    })

    it('accepts lightweight and annotated tag requests', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireTagRequest({ name: 'v1', commitHash, message: null })).toEqual({
            name: 'v1',
            commitHash,
            message: null
        })
        expect(requireTagRequest({ name: 'v1', commitHash, message: 'Release', extra: 1 })).toEqual({
            name: 'v1',
            commitHash,
            message: 'Release'
        })
    })

    it('accepts a branch and a commit to switch to', () => {
        expect(requireSwitchTarget({ name: 'main', isRemote: false })).toEqual({
            name: 'main',
            isRemote: false
        })
        expect(requireSwitchTarget({ name: 'a'.repeat(40), isRemote: false, isCommit: true })).toEqual({
            name: 'a'.repeat(40),
            isRemote: false,
            isCommit: true
        })
    })

    it('accepts a branch request', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireBranchAtRequest({ name: 'fix', commitHash, switchToBranch: false, extra: 1 })).toEqual({
            name: 'fix',
            commitHash,
            switchToBranch: false
        })
    })

    it('accepts a commit message and drops other fields', () => {
        expect(requireCommitMessage({ summary: 'Fix', description: '', extra: 1 })).toEqual({
            summary: 'Fix',
            description: ''
        })
    })

    it('accepts a reset request', () => {
        const commitHash = 'a'.repeat(40)
        expect(requireResetRequest({ mode: 'hard', commitHash, extra: 1 })).toEqual({
            mode: 'hard',
            commitHash
        })
    })

    it('accepts a stash by its position and commit, and nothing else', () => {
        const hash = 'a'.repeat(40)
        expect(requireStashReference({ hash, index: 1, extra: 1 })).toEqual({ hash, index: 1 })
        expect(() => requireStashReference({ hash: 'stash@{0}', index: 0 })).toThrow()
        expect(() => requireStashReference({ hash, index: -1 })).toThrow()
        expect(() => requireStashReference(null)).toThrow()
    })

    it('accepts a patch request for a whole hunk or picked lines', () => {
        const hunk = {
            header: '@@ -1 +1 @@',
            lines: [{ kind: 'added', oldLineNumber: null, newLineNumber: 1, text: 'a' }]
        }
        const change = { path: 'a', status: 'M' }
        expect(requirePatchRequest({ change, operation: 'stage', hunk, pickedLineIndexes: null })).toEqual({
            change,
            operation: 'stage',
            hunk,
            pickedLineIndexes: null
        })
        expect(
            requirePatchRequest({ change, operation: 'restore', hunk, pickedLineIndexes: [0] })
                .pickedLineIndexes
        ).toEqual([0])
    })

    it('drops properties a file change does not have', () => {
        expect(requireFileChange({ path: 'a', status: 'M', extra: 'x' })).toEqual({
            path: 'a',
            status: 'M'
        })
    })

    it.each([
        ['a number as a string', () => requireString(1)],
        ['a string as a boolean', () => requireBoolean('true')],
        ['an empty list', () => requireNonEmptyStrings([])],
        ['a list with a non-string', () => requireNonEmptyStrings(['a', 1])],
        ['a negative count', () => requireCount(-1)],
        ['a fraction as a count', () => requireCount(1.5)],
        ['a short hash', () => requireCommitHash('034eac8')],
        ['an option as a hash', () => requireCommitHash('--output=x')],
        ['an unknown reset mode', () => requireResetRequest({ mode: 'merge', commitHash: 'a'.repeat(40) })],
        ['a reset to a short hash', () => requireResetRequest({ mode: 'soft', commitHash: 'abc1234' })],
        ['a commit message without a description', () => requireCommitMessage({ summary: 'Fix' })],
        ['an unknown commit replay', () => requireCommitReplay('rebase')],
        ['an unknown rewrite kind', () => requireRewriteKind('amend')],
        [
            'a rewrite request without a yes or no for moving branches',
            () =>
                requireRewriteRequest({
                    commitHash: 'a'.repeat(40),
                    headHash: 'b'.repeat(40),
                    message: { summary: 'Fix', description: '' },
                    movesOtherBranches: 'yes'
                })
        ],
        ['an unknown log scope', () => requireLogScope('everything')],
        ['an unknown severity', () => requireSeverity('info')],
        ['an empty string as a non-empty string', () => requireNonEmptyString('')],
        ['null as a change', () => requireFileChange(null)],
        ['an unknown status', () => requireFileChange({ path: 'a', status: 'X' })],
        ['a change without a path', () => requireFileChange({ status: 'M' })],
        ['a non-string original path', () => requireFileChange({ path: 'a', status: 'R', originalPath: 1 })],
        [
            'a commit target on a short hash',
            () => requireSwitchTarget({ name: 'abc1234', isRemote: false, isCommit: true })
        ],
        [
            'a remote commit target',
            () => requireSwitchTarget({ name: 'a'.repeat(40), isRemote: true, isCommit: true })
        ],
        [
            'an option as a branch name',
            () =>
                requireBranchAtRequest({ name: '--force', commitHash: 'a'.repeat(40), switchToBranch: true })
        ],
        [
            'a branch request without the switch choice',
            () => requireBranchAtRequest({ name: 'fix', commitHash: 'a'.repeat(40) })
        ],
        [
            'an unknown patch operation',
            () =>
                requirePatchRequest({
                    change: { path: 'a', status: 'M' },
                    operation: 'add',
                    hunk: { header: '', lines: [] },
                    pickedLineIndexes: null
                })
        ],
        [
            'a negative line index',
            () =>
                requirePatchRequest({
                    change: { path: 'a', status: 'M' },
                    operation: 'stage',
                    hunk: { header: '', lines: [] },
                    pickedLineIndexes: [-1]
                })
        ],
        ['an option as a tag name', () => requireTagName('--delete')],
        ['an option as a remote name', () => requireRemoteName('--mirror')],
        ['an empty remote name', () => requireRemoteName('')],
        ['an option as a remote URL', () => requireRemoteUrl('--upload-pack=touch x')],
        ['an empty remote URL', () => requireRemoteUrl('')],
        ['a remote URL with a line break', () => requireRemoteUrl('https://example.com\n[core]')],
        ['an empty tag name', () => requireTagName('')],
        [
            'a tag request without a message',
            () => requireTagRequest({ name: 'v1', commitHash: 'a'.repeat(40) })
        ],
        [
            'a blank tag message',
            () => requireTagRequest({ name: 'v1', commitHash: 'a'.repeat(40), message: '  ' })
        ],
        [
            'a tag on a short hash',
            () => requireTagRequest({ name: 'v1', commitHash: 'abc1234', message: null })
        ]
    ])('rejects %s', (_description, validate) => {
        expect(validate).toThrow(TypeError)
    })

    it('accepts a file on disk or a git object, and nothing else, as a file source', () => {
        expect(requireFileSource({ kind: 'working-tree', path: 'a.txt', extra: 'x' })).toEqual({
            kind: 'working-tree',
            path: 'a.txt'
        })
        expect(requireFileSource({ kind: 'object', objectName: ':0:a.txt' })).toEqual({
            kind: 'object',
            objectName: ':0:a.txt'
        })
        expect(() => requireFileSource({ kind: 'working-tree', path: '' })).toThrow(TypeError)
        expect(() => requireFileSource({ kind: 'object', path: 'a.txt' })).toThrow(TypeError)
        expect(() => requireFileSource({ kind: 'file', path: 'a.txt' })).toThrow(TypeError)
        expect(() => requireFileSource(null)).toThrow(TypeError)
    })
})

describe('requireBranchJoinRequest', () => {
    const request = { join: 'merge', branchName: 'fix', message: null }

    it('accepts a fast-forward mode and rejects anything else', () => {
        expect(requireBranchJoinRequest({ ...request, fastForward: 'only' })).toEqual({
            ...request,
            fastForward: 'only'
        })
        expect(() => requireBranchJoinRequest({ ...request, fastForward: true })).toThrow(TypeError)
    })
})

describe('requireGitConfigChange', () => {
    const target = { kind: 'local' }

    it('accepts each kind of change and drops other fields', () => {
        expect(
            requireGitConfigChange({
                target,
                name: 'user.name',
                operation: { kind: 'set', value: 'Ann', extra: 1 },
                extra: 1
            })
        ).toEqual({ target, name: 'user.name', operation: { kind: 'set', value: 'Ann' } })
        expect(
            requireGitConfigChange({
                target: { kind: 'file', path: 'C:/x/included.config' },
                name: 'remote.origin.fetch',
                operation: { kind: 'replace', previousValue: 'a', value: 'b' }
            })
        ).toEqual({
            target: { kind: 'file', path: 'C:/x/included.config' },
            name: 'remote.origin.fetch',
            operation: { kind: 'replace', previousValue: 'a', value: 'b' }
        })
        for (const kind of ['add', 'remove-value'] as const) {
            expect(
                requireGitConfigChange({ target, name: 'a.b', operation: { kind, value: '' } }).operation
            ).toEqual({
                kind,
                value: ''
            })
        }
        expect(
            requireGitConfigChange({ target, name: 'a.b', operation: { kind: 'unset' } }).operation
        ).toEqual({
            kind: 'unset'
        })
    })

    it('accepts each of the four config files as a target', () => {
        for (const kind of ['system', 'global', 'local', 'worktree']) {
            expect(
                requireGitConfigChange({ target: { kind }, name: 'a.b', operation: { kind: 'unset' } }).target
            ).toEqual({ kind })
        }
    })

    it('rejects a target that is not a config file', () => {
        const operation = { kind: 'unset' }
        expect(() =>
            requireGitConfigChange({ target: { kind: 'command' }, name: 'a.b', operation })
        ).toThrow()
        expect(() => requireGitConfigChange({ target: { kind: 'file' }, name: 'a.b', operation })).toThrow()
        expect(() =>
            requireGitConfigChange({ target: { kind: 'file', path: '' }, name: 'a.b', operation })
        ).toThrow()
        expect(() => requireGitConfigChange({ target: null, name: 'a.b', operation })).toThrow()
        expect(() => requireGitConfigChange({ name: 'a.b', operation })).toThrow()
    })

    it('rejects a name that is not a config key', () => {
        for (const name of ['', 'nosection', '-c.x', 'a.b\nc', 'a\0.b', 'a.1', 5]) {
            expect(() => requireGitConfigChange({ target, name, operation: { kind: 'unset' } })).toThrow()
        }
    })

    it('rejects a value that is not a string or holds a NUL', () => {
        for (const operation of [
            { kind: 'set', value: 'a\0b' },
            { kind: 'set', value: 1 },
            { kind: 'set' },
            { kind: 'add', value: null },
            { kind: 'replace', previousValue: 'a', value: 'b\0' },
            { kind: 'replace', value: 'b' },
            { kind: 'remove-value', value: 'a\0' },
            { kind: 'other' },
            { value: 'a' },
            null
        ]) {
            expect(() => requireGitConfigChange({ target, name: 'a.b', operation })).toThrow()
        }
    })

    it('accepts a value with line breaks', () => {
        expect(
            requireGitConfigChange({ target, name: 'a.b', operation: { kind: 'set', value: 'a\nb' } })
                .operation
        ).toEqual({
            kind: 'set',
            value: 'a\nb'
        })
    })
})

describe('requireGitConfigChanges', () => {
    it('takes a list with at least one change', () => {
        const change = { target: { kind: 'system' }, name: 'core.editor', operation: { kind: 'unset' } }

        expect(requireGitConfigChanges([change])).toEqual([change])
        expect(() => requireGitConfigChanges([])).toThrow()
        expect(() => requireGitConfigChanges(change)).toThrow()
        expect(() => requireGitConfigChanges([change, {}])).toThrow()
    })
})

describe('interactive rebase arguments', () => {
    const commitHash = 'a'.repeat(40)
    const request = {
        headHash: commitHash,
        baseHash: null,
        lines: [
            { kind: 'commit', action: 'pick', commitHash, message: null },
            { kind: 'merge', commitHash }
        ],
        movesOtherBranches: false,
        onto: null,
        keepsMerges: true
    }

    it('takes a request and each way to say where a list starts', () => {
        expect(requireRebaseRequest(request)).toEqual(request)
        const onto = {
            ...request,
            onto: { kind: 'tag', name: 'v1', commitHash: request.headHash, oldestHash: null },
            keepsMerges: false
        }
        expect(requireRebaseRequest(onto)).toEqual(onto)
        expect(() => requireRebaseRequest({ ...request, keepsMerges: false })).toThrow(TypeError)
        for (const from of [
            { oldestHash: commitHash },
            { count: 3 },
            { unpushed: true },
            { onto: { kind: 'branch', name: 'main' }, keepsMerges: null, oldestHash: commitHash }
        ]) {
            expect(requireRebaseListFrom(from)).toEqual(from)
        }
    })

    it.each([
        ['an unknown action', { kind: 'commit', action: 'exec', commitHash, message: null }],
        ['a line without a message', { kind: 'commit', action: 'pick', commitHash }],
        ['an option for a hash', { kind: 'merge', commitHash: '--exec=x' }]
    ])('refuses %s', (_name, line) => {
        expect(() => requireRebaseRequest({ ...request, lines: [line] })).toThrow(TypeError)
    })

    it('refuses a list of no commits', () => {
        expect(() => requireRebaseListFrom({ count: 0 })).toThrow(TypeError)
    })
})

describe('requireNamedPlace', () => {
    it('takes a branch, or the first characters of a commit hash', () => {
        for (const place of [
            { kind: 'branch', name: 'main' },
            { kind: 'commit', name: 'abCD' }
        ]) {
            expect(requireNamedPlace(place)).toEqual(place)
        }
    })

    it.each(['abc', 'HEAD', '--all', 'a'.repeat(65)])('refuses the commit %s', (name) => {
        expect(() => requireNamedPlace({ kind: 'commit', name })).toThrow(TypeError)
    })
})

describe('requireRemainingCommitsRequest', () => {
    const request = {
        listId: 'abc',
        stoppedMessage: null,
        stretches: [
            [
                { kind: 'commit', action: 'pick', commitHash: 'a'.repeat(40), message: null },
                { kind: 'command', id: 'command-1', text: 'exec npm test' }
            ]
        ]
    }

    it('accepts commit, merge and command lines', () => {
        expect(requireRemainingCommitsRequest(request)).toEqual(request)
    })

    it.each([
        null,
        { ...request, listId: 1 },
        { ...request, stretches: [{}] },
        { ...request, stretches: [[{ kind: 'command', id: 'command-1' }]] },
        { ...request, stretches: [[{ kind: 'commit', action: 'pick', commitHash: 'HEAD', message: null }]] }
    ])('refuses %j', (value) => {
        expect(() => requireRemainingCommitsRequest(value)).toThrow(TypeError)
    })
})

describe('requireGitQuestionAnswer', () => {
    it('accepts a cancel or an answer of single lines', () => {
        expect(requireGitQuestionAnswer(null)).toBeNull()
        expect(requireGitQuestionAnswer({ username: '', secret: 'a b', extra: 1 })).toEqual({
            username: '',
            secret: 'a b'
        })
    })

    it('rejects anything else without repeating it', () => {
        for (const value of [{ username: '', secret: 'hunter2\n' }, { secret: 'x' }, 'yes', undefined]) {
            expect(() => requireGitQuestionAnswer(value)).toThrow(/^Expected an answer$/)
        }
    })
})

describe('typed command requests', () => {
    it('takes text, also with line breaks', () => {
        expect(requireTypedCommandText('git commit -m "a\nb"')).toBe('git commit -m "a\nb"')
        expect(() => requireTypedCommandText(1)).toThrow(TypeError)
        expect(() => requireTypedCommandText('git\0')).toThrow(TypeError)
    })

    it('takes a log query with a list of arguments and nothing else', () => {
        const query = { listArguments: ['--author=Ada'], limit: null, showsGraph: false }
        expect(requireTypedLogQuery({ ...query, extra: 1 })).toEqual(query)
        for (const value of [
            null,
            { ...query, listArguments: '--all' },
            { ...query, listArguments: [1] },
            { ...query, listArguments: ['x'.repeat(100_001)] },
            { ...query, limit: -1 },
            { ...query, showsGraph: 'yes' }
        ]) {
            expect(() => requireTypedLogQuery(value)).toThrow(TypeError)
        }
    })

    it('takes only lists of strings as options', () => {
        const options = { confirmedQuestions: ['a'], trustedFolders: [] }
        expect(requireTypedCommandOptions(options)).toEqual(options)
        expect(() => requireTypedCommandOptions({ confirmedQuestions: true })).toThrow(TypeError)
    })
})

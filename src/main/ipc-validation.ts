import type { TypedLogQuery } from '../shared/typed-command/typed-log'
import type { StashRequest } from '../shared/stash-plan'
import type { GitQuestionAnswer } from '../shared/git-questions'
import type { BisectStep, TypedCommandOptions } from '../shared/gitlantern-api'
import type { ReflogEntryReference, ReflogSource } from '../shared/reflog-types'
import { MENU_COMMAND_NAMES, type MenuCommand, type MenuState } from '../shared/app-menus'
import { COMPARED_COMMITS, type BranchComparison, type ComparedCommits } from '../shared/branch-comparison'
import {
    COMMITTER_DATE,
    FIXUP_KINDS,
    commitOptionDefinition,
    type CommitFixup,
    type CommitOption,
    type CommitRequest,
    type FixupKind
} from '../shared/commit-options'
import {
    BRANCH_JOINS,
    COMMIT_REPLAYS,
    PATCH_OPERATIONS,
    PULL_MODES,
    RESET_MODES,
    type BranchAtRequest,
    type BranchJoin,
    type BranchJoinRequest,
    FAST_FORWARD_MODES,
    type FastForwardMode,
    type CommitReplay,
    type ConflictSide,
    type PatchOperation,
    type PatchRequest,
    type PullMode,
    type ResetMode,
    type ResetRequest,
    type SwitchTarget,
    type TagRequest
} from '../shared/git-actions'
import type { CommitMessage } from '../shared/commit-message'
import { commandProblem, type PlacedCommand, type RebaseCommands } from '../shared/rebase-command'
import {
    CONFIG_FILE_SCOPES,
    type ConfigFileScope,
    type GitConfigChange,
    type GitConfigOperation,
    type GitConfigTarget
} from '../shared/git-config'
import { isValidConfigKey } from '../shared/git-config-keys'
import { LOG_SCOPES, type LogScope } from '../shared/history-types'
import { SEVERITIES, type Severity } from '../shared/notifications'
import { UNDO_DIRECTIONS, type UndoDirection } from '../shared/undo'
import type {
    DiffHunk,
    DiffLine,
    FileChange,
    FileStatus,
    FileSource,
    StashReference
} from '../shared/repository-types'
import type { RemainingCommitsRequest, RemainingLine } from '../shared/remaining-commits'
import type { DropRequest, RewriteRequest } from '../shared/rewrite-types'
import {
    REBASE_ACTIONS,
    type RebaseAction,
    type RebaseCommitLine,
    type RebaseLine,
    type ChangedList,
    type RebaseListFrom,
    type RebasePlace,
    type RebaseRequest
} from '../shared/rebase-list'
import { REWRITE_KINDS, type RewriteKind } from '../shared/rewrite-blocks'

const FILE_STATUSES = new Set<FileStatus>(['M', 'A', 'D', 'R', 'C', 'T', 'U', '?'])
const DIFF_LINE_KINDS = new Set<DiffLine['kind']>(['context', 'added', 'removed', 'no-newline'])

export function requireString(value: unknown): string {
    if (typeof value !== 'string') throw new TypeError('Expected a string')
    return value
}

export function requireBoolean(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new TypeError('Expected a boolean')
    return value
}

export function requireChangedList(value: unknown): ChangedList | null {
    if (value !== null && value !== 'rebase' && value !== 'remaining') {
        throw new TypeError('Expected a list name or null')
    }
    return value
}

export function requireCount(value: unknown): number {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
        throw new TypeError('Expected a count')
    }
    return value as number
}

// A full hash can't be mistaken for an option or a path.
export function requireCommitHash(value: unknown): string {
    if (typeof value !== 'string' || !/^[0-9a-f]{40,64}$/.test(value)) {
        throw new TypeError('Expected a commit hash')
    }
    return value
}

export function requireCommitReplay(value: unknown): CommitReplay {
    if (!COMMIT_REPLAYS.includes(value as CommitReplay)) throw new TypeError('Unknown commit replay')
    return value as CommitReplay
}

export function requireRewriteKind(value: unknown): RewriteKind {
    if (!REWRITE_KINDS.includes(value as RewriteKind)) throw new TypeError('Unknown rewrite kind')
    return value as RewriteKind
}

export function requireResetRequest(value: unknown): ResetRequest {
    const request = value as Partial<ResetRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a reset request')
    if (!RESET_MODES.includes(request.mode as ResetMode)) throw new TypeError('Unknown reset mode')
    return { mode: request.mode as ResetMode, commitHash: requireCommitHash(request.commitHash) }
}

export function requireLogScope(value: unknown): LogScope {
    if (!LOG_SCOPES.includes(value as LogScope)) throw new TypeError('Unknown log scope')
    return value as LogScope
}

export function requireUndoDirection(value: unknown): UndoDirection {
    if (!UNDO_DIRECTIONS.includes(value as UndoDirection)) throw new TypeError('Unknown undo direction')
    return value as UndoDirection
}

export function requirePullMode(value: unknown): PullMode {
    if (!PULL_MODES.includes(value as PullMode)) throw new TypeError('Unknown pull mode')
    return value as PullMode
}

// A name starting with "-" would be read as an option.
export function requireBranchName(value: unknown): string {
    if (typeof value !== 'string' || value === '' || value.startsWith('-')) {
        throw new TypeError('Expected a branch name')
    }
    return value
}

// A name starting with "-" would be read as an option; git checks the rest of the name.
export function requireTagName(value: unknown): string {
    if (typeof value !== 'string' || value === '' || value.startsWith('-')) {
        throw new TypeError('Expected a tag name')
    }
    return value
}

// A name starting with "-" would be read as an option; git checks the rest of the name.
export function requireRemoteName(value: unknown): string {
    if (typeof value !== 'string' || value === '' || value.startsWith('-')) {
        throw new TypeError('Expected a remote name')
    }
    return value
}

// A URL starting with "-" could be read as an option, and a line break would end the config value.
export function requireRemoteUrl(value: unknown): string {
    if (typeof value !== 'string' || value === '' || value.startsWith('-') || /[\0\n\r]/.test(value)) {
        throw new TypeError('Expected a remote URL')
    }
    return value
}

export function requireTagRequest(value: unknown): TagRequest {
    const request = value as Partial<TagRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a tag request')
    if (request.message !== null && (typeof request.message !== 'string' || request.message.trim() === '')) {
        throw new TypeError('Expected a tag message, or null for a lightweight tag')
    }
    return {
        name: requireTagName(request.name),
        commitHash: requireCommitHash(request.commitHash),
        message: request.message ?? null
    }
}

export function requireBranchAtRequest(value: unknown): BranchAtRequest {
    const request = value as Partial<BranchAtRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a branch request')
    return {
        name: requireBranchName(request.name),
        commitHash: requireCommitHash(request.commitHash),
        switchToBranch: requireBoolean(request.switchToBranch)
    }
}

export function requireStashReference(value: unknown): StashReference {
    const stash = value as Partial<StashReference> | null
    if (stash === null || typeof stash !== 'object') throw new TypeError('Expected a stash')
    return { hash: requireCommitHash(stash.hash), index: requireCount(stash.index) }
}

export function requireStashRequest(value: unknown): StashRequest {
    const request = value as Partial<StashRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a stash request')
    return {
        message: requireString(request.message),
        files: request.files === 'staged' ? 'staged' : requireNonEmptyStrings(request.files),
        keepStaged: requireBoolean(request.keepStaged)
    }
}

export function requireReflogSource(value: unknown): ReflogSource {
    const source = value as { kind?: unknown; name?: unknown } | null
    if (source === null || typeof source !== 'object') throw new TypeError('Expected a reflog')
    if (source.kind === 'head') return { kind: 'head' }
    if (source.kind === 'branch' || source.kind === 'remote')
        return { kind: source.kind, name: requireBranchName(source.name) }
    throw new TypeError('Unknown reflog kind')
}

export function requireReflogEntries(value: unknown): ReflogEntryReference[] {
    if (!Array.isArray(value) || value.length === 0) throw new TypeError('Expected reflog entries')
    return value.map((item: unknown) => {
        const entry = item as Partial<ReflogEntryReference> | null
        if (entry === null || typeof entry !== 'object') throw new TypeError('Expected a reflog entry')
        return {
            position: requireCount(entry.position),
            hash: requireCommitHash(entry.hash),
            message: requireString(entry.message),
            time: requireCount(entry.time)
        }
    })
}

export function requireSwitchTarget(value: unknown): SwitchTarget {
    const target = value as Partial<SwitchTarget> | null
    if (target === null || typeof target !== 'object')
        throw new TypeError('Expected a branch or commit to switch to')
    const isRemote = requireBoolean(target.isRemote)
    if (target.isCommit === undefined) return { name: requireBranchName(target.name), isRemote }
    if (!requireBoolean(target.isCommit) || isRemote)
        throw new TypeError("A commit target can't be remote, and isCommit must be true when present")
    return { name: requireCommitHash(target.name), isRemote, isCommit: true }
}

export function requireBranchComparison(value: unknown): BranchComparison {
    const comparison = value as Partial<BranchComparison> | null
    if (comparison === null || typeof comparison !== 'object')
        throw new TypeError('Expected a branch comparison')
    return {
        baseName: requireBranchName(comparison.baseName),
        branchName: requireBranchName(comparison.branchName)
    }
}

export function requireComparedCommits(value: unknown): ComparedCommits {
    if (!COMPARED_COMMITS.includes(value as ComparedCommits)) throw new TypeError('Unknown compared commits')
    return value as ComparedCommits
}

export function requireBranchJoin(value: unknown): BranchJoin {
    if (!BRANCH_JOINS.includes(value as BranchJoin)) throw new TypeError('Unknown branch join')
    return value as BranchJoin
}

export function requireBranchJoinRequest(value: unknown): BranchJoinRequest {
    const request = value as {
        join?: unknown
        branchName?: unknown
        fastForward?: unknown
        message?: unknown
    } | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a branch join request')
    const branchName = requireBranchName(request.branchName)
    const join = requireBranchJoin(request.join)
    if (join !== 'merge') return { join, branchName }
    if (request.message !== null && typeof request.message !== 'string') {
        throw new TypeError('Expected a merge message, or null for a fast-forward')
    }
    const fastForward = requireFastForwardMode(request.fastForward)
    return { join, branchName, fastForward, message: request.message }
}

function requireFastForwardMode(value: unknown): FastForwardMode {
    if (!FAST_FORWARD_MODES.includes(value as FastForwardMode))
        throw new TypeError('Unknown fast-forward mode')
    return value as FastForwardMode
}

export function requireConflictSide(value: unknown): ConflictSide {
    if (value !== 'ours' && value !== 'theirs') throw new TypeError('Expected ours or theirs')
    return value
}

export function requireSeverity(value: unknown): Severity {
    if (!SEVERITIES.includes(value as Severity)) throw new TypeError('Unknown severity')
    return value as Severity
}

const MAX_ANSWER_LENGTH = 4096
const MAX_EDITED_LENGTH = 4 * 1024 * 1024

// An answer goes to git as one line. The errors leave the value out, because it can be a password.
export function requireGitQuestionAnswer(value: unknown): GitQuestionAnswer | null {
    if (value === null) return null
    const { username, secret, text } = (value ?? {}) as Partial<GitQuestionAnswer>
    const isLine = (text: unknown): text is string =>
        typeof text === 'string' && text.length <= MAX_ANSWER_LENGTH && !/[\r\n\0]/.test(text)
    if (!isLine(username) || !isLine(secret)) throw new TypeError('Expected an answer')
    if (text === undefined) return { username, secret }
    if (typeof text !== 'string' || text.length > MAX_EDITED_LENGTH || text.includes('\0')) {
        throw new TypeError('Expected an answer')
    }
    return { username, secret, text }
}

const MAX_TYPED_LINE_LENGTH = 100_000

export function requireBisectStep(value: unknown): BisectStep {
    if (value === 'good' || value === 'bad' || value === 'skip' || value === 'reset') return value
    throw new TypeError('Expected a bisect step')
}

// readTypedLog decides which arguments are allowed.
export function requireTypedLogQuery(value: unknown): TypedLogQuery {
    const query = value as Partial<TypedLogQuery> | null
    const listArguments = query?.listArguments
    if (!query || !Array.isArray(listArguments)) throw new TypeError('Expected a log query')
    if (listArguments.join(' ').length > MAX_TYPED_LINE_LENGTH) throw new TypeError('Expected a log query')
    return {
        listArguments: listArguments.map(requireTypedCommandText),
        limit: query.limit === null ? null : requireCount(query.limit),
        showsGraph: requireBoolean(query.showsGraph)
    }
}

export function requireTypedCommandText(value: unknown): string {
    if (typeof value !== 'string' || value.length > MAX_TYPED_LINE_LENGTH || value.includes('\0')) {
        throw new TypeError('Expected a command')
    }
    return value
}

export function requireTypedCommandOptions(value: unknown): TypedCommandOptions {
    const { confirmedQuestions, trustedFolders } = (value ?? {}) as Partial<TypedCommandOptions>
    return {
        confirmedQuestions: requireStrings(confirmedQuestions),
        trustedFolders: requireStrings(trustedFolders)
    }
}

export function requireNonEmptyString(value: unknown): string {
    if (typeof value !== 'string' || value === '') throw new TypeError('Expected a non-empty string')
    return value
}

function isMenuCommandList(value: unknown): value is MenuCommand[] {
    return Array.isArray(value) && value.every((name) => MENU_COMMAND_NAMES.includes(name as MenuCommand))
}

function isMenuLabels(value: unknown): value is MenuState['labels'] {
    return (
        typeof value === 'object' &&
        value !== null &&
        isMenuCommandList(Object.keys(value)) &&
        Object.values(value).every((label) => typeof label === 'string')
    )
}

export function requireMenuState(value: unknown): MenuState {
    const { runnable, checked, labels } = (value ?? {}) as Partial<Record<keyof MenuState, unknown>>
    if (!isMenuCommandList(runnable) || !isMenuCommandList(checked) || !isMenuLabels(labels)) {
        throw new TypeError('Expected the state of the menu items')
    }
    return { runnable, checked, labels }
}

export function requireStrings(value: unknown): string[] {
    if (!Array.isArray(value)) throw new TypeError('Expected a list of strings')
    return value.map(requireString)
}

export function requireNonEmptyStrings(value: unknown): string[] {
    if (!Array.isArray(value) || value.length === 0) throw new TypeError('Expected a list of paths')
    return value.map(requireString)
}

export function requireFileChange(value: unknown): FileChange {
    const change = value as Partial<FileChange> | null
    if (change === null || typeof change !== 'object') throw new TypeError('Expected a file change')
    if (!FILE_STATUSES.has(change.status as FileStatus)) throw new TypeError('Unknown file status')

    return {
        path: requireString(change.path),
        status: change.status as FileStatus,
        ...(change.originalPath === undefined ? {} : { originalPath: requireString(change.originalPath) })
    }
}

export function requireFileSource(value: unknown): FileSource {
    const source = value as Partial<{ kind: string; path: unknown; objectName: unknown }> | null
    if (source === null || typeof source !== 'object') throw new TypeError('Expected a file source')
    if (source.kind === 'working-tree')
        return { kind: 'working-tree', path: requireNonEmptyString(source.path) }
    if (source.kind === 'object')
        return { kind: 'object', objectName: requireNonEmptyString(source.objectName) }
    throw new TypeError('Unknown file source kind')
}

function requireLineNumber(value: unknown): number | null {
    return value === null ? null : requireCount(value)
}

function requireDiffLine(value: unknown): DiffLine {
    const line = value as Partial<DiffLine> | null
    if (line === null || typeof line !== 'object') throw new TypeError('Expected a diff line')
    if (!DIFF_LINE_KINDS.has(line.kind as DiffLine['kind'])) throw new TypeError('Unknown diff line kind')
    return {
        kind: line.kind as DiffLine['kind'],
        oldLineNumber: requireLineNumber(line.oldLineNumber),
        newLineNumber: requireLineNumber(line.newLineNumber),
        text: requireString(line.text)
    }
}

function requireDiffHunk(value: unknown): DiffHunk {
    const hunk = value as Partial<DiffHunk> | null
    if (hunk === null || typeof hunk !== 'object') throw new TypeError('Expected a diff hunk')
    if (!Array.isArray(hunk.lines)) throw new TypeError('Expected a list of diff lines')
    return { header: requireString(hunk.header), lines: hunk.lines.map(requireDiffLine) }
}

export function requirePatchRequest(value: unknown): PatchRequest {
    const request = value as Partial<PatchRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a patch request')
    if (!PATCH_OPERATIONS.includes(request.operation as PatchOperation)) {
        throw new TypeError('Unknown patch operation')
    }
    const picked: unknown = request.pickedLineIndexes
    if (picked !== null && !Array.isArray(picked)) throw new TypeError('Expected line indexes or null')
    return {
        change: requireFileChange(request.change),
        operation: request.operation as PatchOperation,
        hunk: requireDiffHunk(request.hunk),
        pickedLineIndexes: picked === null ? null : picked.map(requireCount)
    }
}

// GIT_COMMITTER_DATE only reads strict formats, so the form sends an ISO date with its offset.
const ISO_DATE_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/

function requireCommitOption(value: unknown): CommitOption {
    const option = value as Partial<CommitOption> | null
    if (option === null || typeof option !== 'object') throw new TypeError('Expected a commit option')
    const definition = commitOptionDefinition(requireString(option.name))
    if (definition === undefined) throw new TypeError('Not a commit option the form offers')
    if (!definition.takesValue) {
        if (option.value !== undefined) throw new TypeError(`${definition.name} takes no value`)
        return { name: definition.name }
    }

    const optionValue = requireNonEmptyString(option.value)
    if (/[\0\n\r]/.test(optionValue)) throw new TypeError(`${definition.name} has a line break`)
    if (definition.name === COMMITTER_DATE && !ISO_DATE_WITH_OFFSET.test(optionValue)) {
        throw new TypeError('Expected an ISO date with an offset')
    }
    return { name: definition.name, value: optionValue }
}

export function requireCommitMessage(value: unknown): CommitMessage {
    const message = value as Partial<CommitMessage> | null
    if (message === null || typeof message !== 'object') throw new TypeError('Expected a commit message')
    return { summary: requireString(message.summary), description: requireString(message.description) }
}

export function requireDropRequest(value: unknown): DropRequest {
    const request = value as Partial<DropRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a rewrite request')
    return {
        commitHash: requireCommitHash(request.commitHash),
        headHash: requireCommitHash(request.headHash),
        movesOtherBranches: requireBoolean(request.movesOtherBranches)
    }
}

function requireRebaseLine(value: unknown): RebaseLine {
    const line = value as Partial<RebaseCommitLine> | { kind: 'merge'; commitHash?: unknown } | null
    if (line === null || typeof line !== 'object') throw new TypeError('Expected a rebase line')
    const commitHash = requireCommitHash(line.commitHash)
    if (line.kind === 'merge') return { kind: 'merge', commitHash }
    if (line.kind !== 'commit' || !REBASE_ACTIONS.includes(line.action as RebaseAction)) {
        throw new TypeError('Unknown rebase line')
    }
    return {
        kind: 'commit',
        action: line.action as RebaseAction,
        commitHash,
        message: line.message === null ? null : requireCommitMessage(line.message)
    }
}

export function requireCommand(value: unknown): string {
    const command = requireString(value)
    if (commandProblem(command) !== null) throw new TypeError('Expected a command of one line')
    return command
}

function requireRebaseCommands(value: unknown): RebaseCommands {
    const commands = value as Partial<RebaseCommands> | null
    if (commands === null || typeof commands !== 'object' || !Array.isArray(commands.placed)) {
        throw new TypeError('Expected commands')
    }
    return {
        placed: commands.placed.map((placed: Partial<PlacedCommand> | null) => ({
            afterHash: placed?.afterHash === null ? null : requireCommitHash(placed?.afterHash),
            command: requireCommand(placed?.command)
        })),
        afterEveryCommit:
            commands.afterEveryCommit === null ? null : requireCommand(commands.afterEveryCommit)
    }
}

export function requireRebaseRequest(value: unknown): RebaseRequest {
    const request = value as Partial<RebaseRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a rebase request')
    if (!Array.isArray(request.lines)) throw new TypeError('Expected a list of rebase lines')
    const keepsMerges = requireBoolean(request.keepsMerges)
    const onto =
        request.onto === null
            ? null
            : {
                  ...requireRebasePlace(request.onto),
                  commitHash: requireCommitHash(request.onto?.commitHash),
                  oldestHash:
                      request.onto?.oldestHash === null ? null : requireCommitHash(request.onto?.oldestHash)
              }
    if (onto === null && !keepsMerges)
        throw new TypeError('Merges can only be left out of a rebase onto another place')
    return {
        onto,
        keepsMerges,
        headHash: requireCommitHash(request.headHash),
        baseHash: request.baseHash === null ? null : requireCommitHash(request.baseHash),
        lines: request.lines.map(requireRebaseLine),
        movesOtherBranches: requireBoolean(request.movesOtherBranches),
        ...(request.commands === undefined ? {} : { commands: requireRebaseCommands(request.commands) })
    }
}

function requireRemainingLine(value: unknown): RemainingLine {
    const line = value as { kind?: unknown; id?: unknown; text?: unknown; command?: unknown } | null
    if (line?.kind !== 'command') return requireRebaseLine(value)
    return {
        kind: 'command',
        id: requireString(line.id),
        text: requireString(line.text),
        ...(line.command === undefined ? {} : { command: requireCommand(line.command) })
    }
}

export function requireRemainingCommitsRequest(value: unknown): RemainingCommitsRequest {
    const request = value as Partial<RemainingCommitsRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a rebase request')
    if (!Array.isArray(request.stretches)) throw new TypeError('Expected a list of stretches')
    return {
        listId: requireString(request.listId),
        stoppedMessage: request.stoppedMessage === null ? null : requireCommitMessage(request.stoppedMessage),
        stretches: request.stretches.map((stretch) => {
            if (!Array.isArray(stretch)) throw new TypeError('Expected a list of rebase lines')
            return stretch.map(requireRemainingLine)
        })
    }
}

function requireRebasePlace(value: unknown): RebasePlace {
    const place = value as Partial<RebasePlace> | null
    switch (place?.kind) {
        case 'branch':
        case 'remoteBranch':
            return { kind: place.kind, name: requireBranchName(place.name) }
        case 'tag':
            return { kind: place.kind, name: requireTagName(place.name) }
        case 'commit':
            return { kind: place.kind, name: requireCommitHash(place.name) }
        default:
            throw new TypeError('Expected where to rebase onto')
    }
}

// A commit to look up can be named by the first characters of its hash, as someone types them.
export function requireNamedPlace(value: unknown): RebasePlace {
    const place = value as Partial<RebasePlace> | null
    if (place?.kind !== 'commit') return requireRebasePlace(value)
    if (typeof place.name !== 'string' || !/^[0-9a-f]{4,64}$/i.test(place.name)) {
        throw new TypeError('Expected a commit hash')
    }
    return { kind: place.kind, name: place.name }
}

export function requireRebaseListFrom(value: unknown): RebaseListFrom {
    const from = value as Partial<
        Record<'oldestHash' | 'count' | 'unpushed' | 'onto' | 'keepsMerges', unknown>
    > | null
    if (from === null || typeof from !== 'object') throw new TypeError('Expected where a list starts')
    if (from.onto !== undefined) {
        return {
            onto: requireRebasePlace(from.onto),
            keepsMerges: from.keepsMerges === null ? null : requireBoolean(from.keepsMerges),
            ...(from.oldestHash === undefined ? {} : { oldestHash: requireCommitHash(from.oldestHash) })
        }
    }
    if (from.oldestHash !== undefined) return { oldestHash: requireCommitHash(from.oldestHash) }
    if (from.unpushed === true) return { unpushed: true }
    const count = requireCount(from.count)
    if (count === 0) throw new TypeError('Expected a count')
    return { count }
}

export function requireRewriteRequest(value: unknown): RewriteRequest {
    const request = requireDropRequest(value)
    return { ...request, message: requireCommitMessage((value as Partial<RewriteRequest>).message) }
}

export function requireCommitRequest(value: unknown): CommitRequest {
    const request = value as Partial<CommitRequest> | null
    if (request === null || typeof request !== 'object') throw new TypeError('Expected a commit request')
    if (!Array.isArray(request.options)) throw new TypeError('Expected a list of commit options')

    const options = request.options.map(requireCommitOption)
    const names = options.map((option) => option.name)
    const repeated = names.find(
        (name, index) => names.indexOf(name) !== index && !commitOptionDefinition(name)?.repeatable
    )
    if (repeated !== undefined) throw new TypeError(`${repeated} is set more than once`)

    return {
        summary: requireString(request.summary),
        description: requireString(request.description),
        amend: requireBoolean(request.amend),
        keepMessage: requireBoolean(request.keepMessage),
        options,
        ...(request.fixup === undefined ? {} : { fixup: requireCommitFixup(request.fixup) })
    }
}

function requireCommitFixup(value: unknown): CommitFixup {
    const fixup = value as Partial<CommitFixup> | null
    if (fixup === null || typeof fixup !== 'object') throw new TypeError('Expected a fixup')
    if (!FIXUP_KINDS.includes(fixup.kind as FixupKind)) throw new TypeError('Unknown fixup kind')
    return { kind: fixup.kind as FixupKind, commitHash: requireCommitHash(fixup.commitHash) }
}

// A NUL would end the value early in the arguments git receives.
function requireConfigValue(value: unknown): string {
    if (typeof value !== 'string' || value.includes('\0')) throw new TypeError('Expected a config value')
    return value
}

export function requireConfigKey(value: unknown): string {
    if (typeof value !== 'string' || !isValidConfigKey(value)) throw new TypeError('Expected a config key')
    return value
}

export function requireConfigFileScope(value: unknown): ConfigFileScope {
    if (!CONFIG_FILE_SCOPES.includes(value as ConfigFileScope)) throw new TypeError('Unknown config file')
    return value as ConfigFileScope
}

function requireConfigTarget(value: unknown): GitConfigTarget {
    const target = value as Partial<GitConfigTarget> | null
    if (target === null || typeof target !== 'object') throw new TypeError('Expected a config file')
    if (target.kind === 'file') return { kind: 'file', path: requireNonEmptyString(target.path) }
    return { kind: requireConfigFileScope(target.kind) }
}

function requireConfigOperation(value: unknown): GitConfigOperation {
    const operation = value as Record<string, unknown> | null
    if (operation === null || typeof operation !== 'object') throw new TypeError('Expected a config change')
    switch (operation.kind) {
        case 'set':
        case 'add':
        case 'remove-value':
            return { kind: operation.kind, value: requireConfigValue(operation.value) }
        case 'replace':
            return {
                kind: 'replace',
                previousValue: requireConfigValue(operation.previousValue),
                value: requireConfigValue(operation.value)
            }
        case 'unset':
            return { kind: 'unset' }
        default:
            throw new TypeError('Unknown config change')
    }
}

/** A change to one config key. The caller checks that an include file is one the last read found. */
export function requireGitConfigChange(value: unknown): GitConfigChange {
    const change = value as Partial<GitConfigChange> | null
    if (change === null || typeof change !== 'object') throw new TypeError('Expected a config change')
    return {
        target: requireConfigTarget(change.target),
        name: requireConfigKey(change.name),
        operation: requireConfigOperation(change.operation)
    }
}

export function requireGitConfigChanges(value: unknown): GitConfigChange[] {
    if (!Array.isArray(value) || value.length === 0) throw new TypeError('Expected config changes')
    return value.map(requireGitConfigChange)
}

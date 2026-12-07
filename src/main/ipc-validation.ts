import {
    COMMITTER_DATE,
    commitOptionDefinition,
    type CommitOption,
    type CommitRequest
} from '../shared/commit-options'
import {
    PATCH_OPERATIONS,
    PULL_MODES,
    type PatchOperation,
    type PatchRequest,
    type PullMode,
    type SwitchTarget,
    type TagRequest
} from '../shared/git-actions'
import { LOG_SCOPES, type LogScope } from '../shared/history-types'
import { SEVERITIES, type Severity } from '../shared/notifications'
import type { DiffHunk, DiffLine, FileChange, FileStatus } from '../shared/repository-types'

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

export function requireLogScope(value: unknown): LogScope {
    if (!LOG_SCOPES.includes(value as LogScope)) throw new TypeError('Unknown log scope')
    return value as LogScope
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

export function requireSwitchTarget(value: unknown): SwitchTarget {
    const target = value as Partial<SwitchTarget> | null
    if (target === null || typeof target !== 'object') throw new TypeError('Expected a branch to switch to')
    return { name: requireBranchName(target.name), isRemote: requireBoolean(target.isRemote) }
}

export function requireSeverity(value: unknown): Severity {
    if (!SEVERITIES.includes(value as Severity)) throw new TypeError('Unknown severity')
    return value as Severity
}

export function requireNonEmptyString(value: unknown): string {
    if (typeof value !== 'string' || value === '') throw new TypeError('Expected a non-empty string')
    return value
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
        options
    }
}

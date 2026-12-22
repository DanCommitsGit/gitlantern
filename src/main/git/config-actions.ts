import type { GitAction } from '../../shared/git-actions'
import type { GitConfigOperation } from '../../shared/git-config'
import { maskedConfigValue } from '../../shared/git-config-keys'

function operationArguments(name: string, operation: GitConfigOperation): string[] {
    switch (operation.kind) {
        case 'set':
            return ['--', name, operation.value]
        case 'replace':
            return ['--fixed-value', '--', name, operation.value, operation.previousValue]
        case 'add':
            return ['--add', '--', name, operation.value]
        case 'unset':
            return ['--unset', '--', name]
        case 'remove-value':
            return ['--fixed-value', '--unset', '--', name, operation.value]
    }
}

function withMaskedValues(name: string, operation: GitConfigOperation): GitConfigOperation {
    const mask = (value: string): string => maskedConfigValue(name, value)
    switch (operation.kind) {
        case 'set':
        case 'add':
        case 'remove-value':
            return { ...operation, value: mask(operation.value) }
        case 'replace':
            return {
                ...operation,
                value: mask(operation.value),
                previousValue: mask(operation.previousValue)
            }
        case 'unset':
            return operation
    }
}

/** Every value a change names: the new value, and also the old one for a replace. */
export function valuesOf(operation: GitConfigOperation): string[] {
    switch (operation.kind) {
        case 'set':
        case 'add':
        case 'remove-value':
            return [operation.value]
        case 'replace':
            return [operation.previousValue, operation.value]
        case 'unset':
            return []
    }
}

/**
 * The `git config` command for one change. `scopeOption` is `['--global']` or `['--file', path]`, and so on, and
 * `typedScopeOption` is what you'd type when that differs. The command as typed shows values that can hold
 * credentials masked.
 */
export function configChangeAction(
    scopeOption: string[],
    name: string,
    operation: GitConfigOperation,
    typedScopeOption = scopeOption
): GitAction {
    // The typed command leaves out the `--` that keeps a name or value from being read as an option.
    const typedOperation = operationArguments(name, withMaskedValues(name, operation))
    typedOperation.splice(typedOperation.indexOf('--'), 1)
    return {
        typedArguments: ['config', ...typedScopeOption, ...typedOperation],
        gitArguments: ['config', ...scopeOption, ...operationArguments(name, operation)],
        differsFromTyped: typedScopeOption.join(' ') !== scopeOption.join(' ')
    }
}

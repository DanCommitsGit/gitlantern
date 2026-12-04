import { useState } from 'react'
import {
    COMMITTER_DATE,
    commitOptionDefinition,
    type CommitOption,
    type CommitOptionDefinition
} from '../../shared/commit-options'
import { isoDateWithOffset } from './date-text'
import { logError } from './report-errors'

export interface AddedCommitOption {
    // Tells apart two trailers with the same name.
    key: number
    definition: CommitOptionDefinition
    value: string
    // For a date: unix seconds git read from the value, null when git can't read it, undefined while reading.
    dateSeconds?: number | null
}

export interface CommitOptionsState {
    added: AddedCommitOption[]
    // Key of the most recently added option. CommitOptionList focuses that option's field, if it has one. null until one is added.
    lastAddedKey: number | null
    add(definition: CommitOptionDefinition): void
    remove(key: number): void
    setValue(key: number, value: string): void
    clear(): void
    // False while a value is missing or a date can't be read.
    complete: boolean
    // What git is given; a committer date is sent in a format GIT_COMMITTER_DATE reads.
    options: CommitOption[]
}

function isComplete(option: AddedCommitOption): boolean {
    if (!option.definition.takesValue) return true
    if (option.value.trim() === '') return false
    return !option.definition.date || typeof option.dateSeconds === 'number'
}

function toCommitOption(option: AddedCommitOption): CommitOption {
    if (!option.definition.takesValue) return { name: option.definition.name }
    if (option.definition.name === COMMITTER_DATE && typeof option.dateSeconds === 'number') {
        return { name: COMMITTER_DATE, value: isoDateWithOffset(option.dateSeconds) }
    }
    return { name: option.definition.name, value: option.value.trim() }
}

let nextKey = 0

export function useCommitOptions(): CommitOptionsState {
    const [added, setAdded] = useState<AddedCommitOption[]>([])
    const [lastAddedKey, setLastAddedKey] = useState<number | null>(null)

    function update(key: number, change: Partial<AddedCommitOption>): void {
        setAdded((current) =>
            current.map((option) => (option.key === key ? { ...option, ...change } : option))
        )
    }

    function readDate(key: number, value: string): void {
        if (value.trim() === '') return
        void window.api
            .readDate(value.trim())
            .catch((error: unknown) => {
                logError(error)
                return null
            })
            .then((dateSeconds) =>
                // A later keystroke may have changed the value while git was reading this one.
                setAdded((current) =>
                    current.map((option) =>
                        option.key === key && option.value === value ? { ...option, dateSeconds } : option
                    )
                )
            )
    }

    return {
        added,
        lastAddedKey,
        add: (definition) => {
            const known = commitOptionDefinition(definition.name)
            if (known === undefined) return
            nextKey += 1
            setAdded((current) => [...current, { key: nextKey, definition: known, value: '' }])
            setLastAddedKey(nextKey)
        },
        remove: (key) => setAdded((current) => current.filter((option) => option.key !== key)),
        setValue: (key, value) => {
            const option = added.find((candidate) => candidate.key === key)
            update(key, { value, ...(option?.definition.date ? { dateSeconds: undefined } : {}) })
            if (option?.definition.date) readDate(key, value)
        },
        clear: () => setAdded([]),
        complete: added.every(isComplete),
        options: added.map(toCommitOption)
    }
}

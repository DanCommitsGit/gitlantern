import { describe, expect, it } from 'vitest'
import {
    MAX_STORED_DATA_LENGTH,
    renameStoredKey,
    repairStoredData,
    type StoredDataChange,
    type StoredDataRepairs
} from './stored-data'

interface Example {
    enabled: boolean
    name: string | null
}

const DEFAULTS: Example = { enabled: false, name: null }

const REPAIRS: StoredDataRepairs<Example> = {
    enabled: (value) => (typeof value === 'boolean' ? value : undefined),
    name: (value) => (typeof value === 'string' || value === null ? value : undefined)
}

// Format 1 renamed "active" to "enabled", and format 2 renamed "title" to "name".
const CHANGES: StoredDataChange[] = [
    (stored) => renameStoredKey(stored, 'active', 'enabled'),
    (stored) => renameStoredKey(stored, 'title', 'name')
]

function repair(text: string): ReturnType<typeof repairStoredData<Example>> {
    return repairStoredData(text, DEFAULTS, REPAIRS)
}

function repairWithChanges(text: string): ReturnType<typeof repairStoredData<Example>> {
    return repairStoredData(text, DEFAULTS, REPAIRS, CHANGES)
}

describe('repairStoredData', () => {
    it('keeps valid data unchanged', () => {
        expect(repair('{"enabled":true,"name":"site","formatVersion":0}')).toEqual({
            data: { enabled: true, name: 'site', formatVersion: 0 },
            changed: false,
            resets: [],
            formatChange: null
        })
    })

    it('resets only the key with a wrong value', () => {
        expect(repair('{"enabled":"yes","name":"site","formatVersion":0}')).toEqual({
            data: { enabled: false, name: 'site', formatVersion: 0 },
            changed: true,
            resets: [{ key: 'enabled', storedValue: 'yes' }],
            formatChange: null
        })
    })

    it('keeps unknown keys', () => {
        expect(repair('{"enabled":true,"name":"site","newerSetting":[1],"formatVersion":0}')).toEqual({
            data: { enabled: true, name: 'site', newerSetting: [1], formatVersion: 0 },
            changed: false,
            resets: [],
            formatChange: null
        })
    })

    it('keeps unknown keys while resetting a wrong value', () => {
        expect(repair('{"enabled":"yes","newerSetting":[1]}').data).toEqual({
            enabled: false,
            name: null,
            newerSetting: [1],
            formatVersion: 0
        })
    })

    it('fills in missing keys', () => {
        expect(repair('{"enabled":true,"formatVersion":0}')).toEqual({
            data: { enabled: true, name: null, formatVersion: 0 },
            changed: true,
            resets: [],
            formatChange: null
        })
    })

    it('runs every change on a file without a format', () => {
        expect(repairWithChanges('{"active":true,"title":"site"}')).toEqual({
            data: { enabled: true, name: 'site', formatVersion: 2 },
            changed: true,
            resets: [],
            formatChange: { from: 0, to: 2 }
        })
    })

    it('runs only the changes newer than the file', () => {
        expect(
            repairWithChanges('{"active":true,"enabled":false,"title":"site","formatVersion":1}').data
        ).toEqual({
            active: true,
            enabled: false,
            name: 'site',
            formatVersion: 2
        })
    })

    it('runs no change on a file in the current format', () => {
        expect(repairWithChanges('{"enabled":true,"name":null,"title":"site","formatVersion":2}')).toEqual({
            data: { enabled: true, name: null, title: 'site', formatVersion: 2 },
            changed: false,
            resets: [],
            formatChange: null
        })
    })

    it('keeps the format of a file from a newer version and runs no change', () => {
        expect(repairWithChanges('{"active":true,"enabled":false,"name":null,"formatVersion":3}')).toEqual({
            data: { active: true, enabled: false, name: null, formatVersion: 3 },
            changed: false,
            resets: [],
            formatChange: null
        })
    })

    it.each([['"2"'], ['-1'], ['1.5']])('treats a format of %s as no format', (format) => {
        expect(repairWithChanges(`{"active":true,"formatVersion":${format}}`).formatChange).toEqual({
            from: 0,
            to: 2
        })
    })

    it('keeps the value under the new key name when both names hold one', () => {
        expect(repairWithChanges('{"active":false,"enabled":true}').data).toEqual({
            enabled: true,
            name: null,
            formatVersion: 2
        })
    })

    it('reports a reset of the whole file when it is not an object', () => {
        expect(repairWithChanges('[1]')).toMatchObject({
            data: { ...DEFAULTS, formatVersion: 2 },
            resets: [{ key: null, storedValue: [1] }],
            formatChange: null
        })
    })

    it('ignores a byte order mark', () => {
        expect(repair('﻿{"enabled":true,"name":"site"}').data).toEqual({
            enabled: true,
            name: 'site',
            formatVersion: 0
        })
    })

    it.each([['[true]'], ['"text"'], ['null']])('uses the defaults for %s', (text) => {
        expect(repair(text).data).toEqual({ ...DEFAULTS, formatVersion: 0 })
    })

    it('treats a key named after an object property as unknown', () => {
        expect(repair('{"constructor":true}').data).toEqual({
            ...DEFAULTS,
            constructor: true,
            formatVersion: 0
        })
    })

    it('throws a SyntaxError for text that is not JSON', () => {
        expect(() => repair('{ enabled: tru')).toThrow(SyntaxError)
    })

    it('throws a SyntaxError for a file over the size limit', () => {
        const text = JSON.stringify({ enabled: true, pasted: 'x'.repeat(MAX_STORED_DATA_LENGTH) })

        expect(() => repair(text)).toThrow(SyntaxError)
    })
})

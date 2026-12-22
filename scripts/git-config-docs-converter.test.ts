import { describe, expect, it } from 'vitest'
import { convertConfigDocs, convertConfigFile, includedConfigFiles } from './git-config-docs-converter.mts'

describe('convertConfigFile', () => {
    it('joins the tab-indented lines under a key line, and starts a paragraph at a line holding only +', () => {
        expect(
            convertConfigFile(
                [
                    '`core.example`::',
                    '\tFirst line',
                    '\tsecond line.',
                    '+',
                    'Next paragraph.',
                    '',
                    '`core.other`::',
                    '\tOther.'
                ].join('\n')
            )
        ).toEqual({
            'core.example': 'First line second line.\n\nNext paragraph.',
            'core.other': 'Other.'
        })
    })

    it('gives keys on consecutive lines the same description', () => {
        expect(convertConfigFile('`a.one`::\n`a.two`::\n\tShared.')).toEqual({
            'a.one': 'Shared.',
            'a.two': 'Shared.'
        })
    })

    it('reads keys without backticks and keys marked deprecated', () => {
        expect(convertConfigFile('a.b::\n\tPlain.\n\n`a.c` (deprecated)::\n\tOld.')).toEqual({
            'a.b': 'Plain.',
            'a.c': 'Old.'
        })
    })

    it('keeps what ifndef::with-breaking-changes holds and drops what ifdef::with-breaking-changes holds', () => {
        const text = [
            '`a.b`::',
            'ifndef::with-breaking-changes[]',
            '\tOld default.',
            'endif::with-breaking-changes[]',
            'ifdef::with-breaking-changes[]',
            '\tNew default.',
            'endif::with-breaking-changes[]'
        ].join('\n')

        expect(convertConfigFile(text)).toEqual({ 'a.b': 'Old default.' })
    })

    it('converts markup to plain text and keeps code in backticks', () => {
        const text = [
            '`a.b`::',
            "\tSee linkgit:git-rebase[1] for the 'details', which are *important* and use {litdd}force.",
            '\tUse `--no-{litdd}x` and `+a+b+` as written.'
        ].join('\n')

        expect(convertConfigFile(text)['a.b']).toBe(
            'See git rebase for the details, which are important and use --force. Use `--no-{litdd}x` and `a+b` as written.'
        )
    })

    it('turns list items into paragraphs that start with the term', () => {
        const text = [
            '`a.b`::',
            '\tValues:',
            '`true`;; does it',
            '\tover two lines',
            '`false`;; does not'
        ].join('\n')

        expect(convertConfigFile(text)['a.b']).toBe(
            'Values:\n\n`true`: does it over two lines\n\n`false`: does not'
        )
    })

    it('skips block delimiters and the text after a description', () => {
        const text = [
            '`a.b`::',
            '\tText.',
            '+',
            '--',
            '\tMore.',
            '--',
            '',
            'Closing remark about the section.'
        ].join('\n')

        expect(convertConfigFile(text)).toEqual({ 'a.b': 'Text.\n\nMore.' })
    })

    it('describes each setting listed under a section.* key', () => {
        const text = [
            'advice.*::',
            '\tAll advice.',
            '+',
            '--',
            '\taddEmbeddedRepo::',
            '\t\tShown for embedded repositories.',
            '\taddIgnoredFile::',
            '\t\tShown for ignored files.',
            '--'
        ].join('\n')

        expect(convertConfigFile(text)).toEqual({
            'advice.*': 'All advice.',
            'advice.addEmbeddedRepo': 'Shown for embedded repositories.',
            'advice.addIgnoredFile': 'Shown for ignored files.'
        })
    })

    it('ignores a line that is not a key and not under one', () => {
        expect(convertConfigFile('`gitdir`::\n\tNot a setting.')).toEqual({})
    })
})

describe('convertConfigDocs', () => {
    it('takes only the include settings from config.adoc', () => {
        const main = '`gitdir`::\n\tx\n`include.path`::\n\tIncludes.\n`other.key`::\n\tNot used.'

        expect(
            convertConfigDocs({ name: 'config.adoc', text: main }, [
                { name: 'a.adoc', text: '`a.b`::\n\tB.' }
            ])
        ).toEqual({
            'include.path': 'Includes.',
            'a.b': 'B.'
        })
    })
})

describe('includedConfigFiles', () => {
    it('lists the files under config/ that are included', () => {
        expect(
            includedConfigFiles(
                'Text\n\ninclude::config/add.adoc[]\n\ninclude::{build_dir}/x.adoc[]\n\ninclude::config/core.adoc[]\n'
            )
        ).toEqual(['add.adoc', 'core.adoc'])
    })
})

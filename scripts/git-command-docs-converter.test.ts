import { describe, expect, it } from 'vitest'
import { convertCommandDoc, includedDocFiles, listedCommands } from './git-command-docs-converter.mts'

const page = `git-log(1)
==========

NAME
----
git-log - Show commit
logs

OPTIONS
-------
:git-log: 1
include::options.adoc[]

\`-u\`::
\`--include-untracked\`::
\`--no-include-untracked\`::
	This option is only valid for \`push\`.
+
Include _untracked_ files, e.g. new ones. Then more.

--[no-]verify::
	Run hooks:

\`-o <string>\`::
\`--push-option=<string>\`::
	Send a string.

--updateref::
	Update \`<ref>@\\{0\\}\`.
`

const included = `ifdef::git-log[]
--graph::
	Draw a graph.
endif::git-log[]
ifndef::git-log[]
--count::
	Count.
endif::git-log[]
`

describe('the command documentation converter', () => {
    it('reads the summary and the first sentence about each option, with the included files', () => {
        expect(convertCommandDoc('log', page, new Map([['options.adoc', included]]))).toEqual({
            summary: 'Show commit logs',
            options: [
                { names: ['--graph'], description: 'Draw a graph.' },
                {
                    names: ['-u', '--include-untracked', '--no-include-untracked'],
                    description: 'Include untracked files, e.g. new ones.'
                },
                { names: ['--verify', '--no-verify'], description: 'Run hooks.' },
                { names: ['-o', '--push-option='], description: 'Send a string.' },
                { names: ['--updateref'], description: 'Update <ref>@{0}.' }
            ]
        })
    })

    it('finds the commands and the included files, apart from the config documentation', () => {
        expect(listedCommands('# git-no\ngit-add    mainporcelain\ngitk   mainporcelain\n')).toEqual(['add'])
        expect(includedDocFiles('include::a.adoc[]\ninclude::config/add.adoc[]\n')).toEqual(['a.adoc'])
    })
})

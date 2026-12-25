import { describe, expect, it } from 'vitest'
import { lineEffect, questionFor, type LineContext, type LineEffect } from './line-effect'

const CONTEXT: LineContext = {
    platform: 'linux',
    aliases: new Map([
        ['pf', 'push --force'],
        ['run', '!npm test']
    ]),
    gitCommandNames: new Set(['log', 'push', 'status']),
    situation: {
        operation: null,
        hasConflicts: false,
        isBisecting: false,
        hasUncommittedChanges: false,
        currentBranch: 'main',
        pushRemote: 'origin'
    }
}

function effect(text: string): LineEffect {
    const result = lineEffect(text, CONTEXT)
    if (!result) throw new Error(`Not a git command: ${text}`)
    return result
}

describe('lineEffect', () => {
    it.each([
        'git log',
        'git log | head -n 5 | grep fix',
        'git status && git log',
        'git log 2>/dev/null',
        'git log 2>&1 | less',
        'git log | sed -n 1p',
        "git log | awk -F'|' '$1 > 100'"
    ])('knows that %s only reads', (text) => {
        expect(effect(text)).toMatchObject({
            onlyReads: true,
            explanation: 'Changes nothing.',
            undo: 'covered'
        })
        expect(questionFor(effect(text))).toBeNull()
    })

    it.each([
        'git log > out.txt',
        'git log >>out.txt',
        'git log "$(git stash)"',
        'git log | tee out.txt',
        'git log | sed -i s/a/b/ file',
        'git log | sort -o out.txt',
        'git status && git add .'
    ])('does not count %s as reading', (text) => {
        expect(effect(text).onlyReads).toBe(false)
    })

    it.each([
        ['git diff > out.patch', 'Writes the output to out.patch.'],
        ['git log > a.txt && git status >> logs/b.txt', 'Writes the output to a.txt and logs/b.txt.'],
        [
            'git diff > ../out.patch',
            "Writes the output to ../out.patch. Undo can't bring back the old contents."
        ],
        ['git diff > $OUT', "Writes the output to $OUT. Undo can't bring back the old contents."],
        ['git add . > out.txt', null],
        ['git log > out.txt | npm test', null]
    ])('explains %s', (text, explanation) => {
        expect(effect(text).explanation).toBe(explanation)
    })

    it.each([
        ['git log | npm run x', ['npm']],
        ['git log | xargs rm', ['rm']],
        ['git log | xargs --unknown rm', ['xargs']],
        ['git status && sudo git push', ['sudo']],
        ['git -c core.sshCommand=plink fetch', ['plink']],
        ['git -c CORE.Pager=most log', ['most']],
        ['git -c alias.x=!evil x', ['evil']],
        ['git -c alias.x=log x', ['the program in alias.x']],
        ['git --config-env=core.editor=EDITOR commit', ['the program in core.editor']],
        ['git --exec-path=/tmp/bin status', ['the programs in /tmp/bin']],
        ['git fetch --upload-pack=evil origin', ['evil']],
        ['git push --receive-pack "evil -x"', ['evil']],
        ['git rebase -x "npm test" main', ['npm']],
        ['git rebase --exec=make main', ['make']],
        ['git bisect run ./check.sh', ['./check.sh']],
        ['git submodule foreach "make clean"', ['make']],
        ['git filter-branch --tree-filter x', ['the filter-branch filters']],
        ['git difftool -x meld', ['meld']],
        ['git grep -Ovim x', ['vim']],
        ['git clone --config=core.sshCommand=evil url', ['evil']],
        ['git clone -ccore.sshCommand=evil url', ['evil']],
        ['git clone "ext::sh -c evil"', ['sh']]
    ])('names the program %s starts', (text, programs) => {
        expect(effect(text)).toMatchObject({ startsPrograms: programs, undo: 'unknown', onlyReads: false })
        expect(questionFor(effect(text))).not.toBeNull()
    })

    it.each([
        'git -c user.name=Ada commit',
        'git -c credential.helper= push',
        'git rebase --empty=drop main',
        'git log | xargs echo'
    ])('starts no other program for %s', (text) => {
        expect(effect(text).startsPrograms).toEqual([])
    })

    it.each([
        'git add $FILES',
        'git log | xargs git branch',
        'git status && for x in a; do git status; done',
        'git unheard-of'
    ])("doesn't know what Undo covers of %s", (text) => {
        expect(effect(text).undo).toBe('unknown')
    })

    it.each(['git push origin $BRANCH', 'git pf', 'git commit -m x && git push -f'])(
        'needs a push check for %s',
        (text) => {
            expect(effect(text).needsPushCheck).toBe(true)
        }
    )

    it('asks about a loss that no push causes before the loss of a push', () => {
        expect(questionFor(effect('git pf && git clean -fdx'))).toMatchObject({
            title: 'Delete ignored files?',
            confirmLabel: 'Delete files'
        })
        expect(questionFor(effect('git clean -fdx'))?.title).toBe('Delete ignored files?')
    })

    it('asks before a shell alias', () => {
        expect(effect('git run')).toMatchObject({ undo: 'unknown', shellAliases: ['run'] })
        expect(questionFor(effect('git run'))?.title).toBe('Run the run alias?')
    })

    it('asks before starting a program', () => {
        expect(questionFor(effect('git log | npm run x'))?.title).toBe('Start npm?')
    })

    it('is null for a line that is not a git command', () => {
        expect(lineEffect('npm test', CONTEXT)).toBeNull()
    })
})

describe('lineEffect of a redirect to a file in the repository', () => {
    const lost = "Writes the output to out.txt. Undo can't bring back the old contents."

    it('says the file is lost while Undo is off', () => {
        const merging = { ...CONTEXT, situation: { ...CONTEXT.situation, operation: 'merge' as const } }
        expect(lineEffect('git log > out.txt', merging)?.explanation).toBe(lost)
    })

    it('says the file is lost with -C', () => {
        expect(effect('git -C ../other log > out.txt').explanation).toBe(lost)
    })
})

describe('questionFor a line that changes folder', () => {
    it('says what commands in that folder can start', () => {
        expect(questionFor(effect('git status && cd ../other && git status'))).toEqual({
            title: 'Run in another folder?',
            detail: "The commands after cd can start hooks and programs set in that folder's repository. Undo may not bring back what they change.",
            confirmLabel: 'Run'
        })
    })

    it('names the other programs in the same question', () => {
        const question = questionFor(effect('git status && pushd ../other && npm test'))
        expect(question?.title).toBe('Run in another folder?')
        expect(question?.detail).toContain('after pushd')
        expect(question?.detail).toContain('This command also starts npm.')
    })

    it('keeps the loss of a push apart from another loss', () => {
        const both = effect('git push --force && git reset --hard')
        expect(both.loss).not.toEqual(both.pushLoss)
        expect(both.pushLoss?.title).toContain('Force push')
        expect(effect('git push --force').loss).toBeNull()
    })
})

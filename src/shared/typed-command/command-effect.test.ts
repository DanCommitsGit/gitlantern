import { describe, expect, it } from 'vitest'
import { commandEffect } from './command-effect'
import { commandLoss } from './command-loss'
import type { CommandSituation } from './command-situation'
import { readGitCommand } from './read-git-command'
import { splitWords } from './split-words'

const CALM: CommandSituation = {
    operation: null,
    hasConflicts: false,
    isBisecting: false,
    hasUncommittedChanges: true,
    currentBranch: 'main',
    pushRemote: 'origin'
}
const MERGING: CommandSituation = { ...CALM, operation: 'merge' }

function effect(text: string, situation = CALM): ReturnType<typeof commandEffect> {
    const words = splitWords(text, { platform: 'linux' }).words.map((word) => word.value)
    return commandEffect({ ...readGitCommand(words), isShellAlias: false }, situation)
}

describe('commandEffect', () => {
    it.each([
        'log --oneline',
        'show HEAD',
        'diff --staged',
        'status -sb',
        'branch -r',
        'branch',
        'branch -a',
        'branch -vv',
        'branch --list fix*',
        'branch --contains HEAD',
        'branch --merged',
        'tag',
        'tag -l v*',
        'tag -n5',
        'remote -v',
        'remote show origin',
        'remote get-url origin',
        'stash list',
        'stash show -p',
        'reflog',
        'reflog show main',
        'config user.name',
        'config --get user.name',
        'config --global --list',
        'config get user.name',
        'config list',
        'worktree list',
        'bisect log',
        'bisect visualize --oneline',
        'submodule status',
        'notes',
        'notes show',
        'grep -n needle',
        'ls-remote origin',
        'push -h',
        '--version'
    ])('knows that %s only reads', (text) => {
        expect(effect(text)).toMatchObject({ onlyReads: true, explanation: 'Changes nothing.', loses: null })
    })

    it.each([
        'branch fix',
        'branch -v fix',
        'branch -d fix',
        'branch -m old new',
        'branch -u origin/main',
        'tag v1',
        'tag -d v1',
        'diff --output=patch',
        'log --outp patch',
        'fsck --lost-found',
        'grep -Ovim needle',
        'ls-remote --upload-pack=evil origin',
        'remote -v update',
        'remote add fork url',
        'stash',
        'stash drop',
        'reflog expire --all',
        'config user.name Ada',
        'config --add user.name Ada',
        'config --unset user.name',
        'config --edit',
        'config set user.name Ada',
        'worktree add ../x',
        'bisect visualize main',
        'submodule update',
        'notes add',
        'unheard-of',
        '-c alias.x=!y'
    ])('does not count %s as reading', (text) => {
        expect(effect(text).onlyReads).toBe(false)
    })

    it.each([
        ['push --force', 'Commits that only the remote has'],
        ['push -uf origin main', 'Commits that only the remote has'],
        ['push --force-w', 'Commits that only the remote has'],
        ['push origin +main', 'Commits that only the remote has'],
        ['push --mirror', 'Commits that only the remote has'],
        ['push origin :fix', 'push deletes'],
        ['push origin --delete fix', 'push deletes'],
        ['push --prune origin', 'push deletes'],
        ['clean -fdx', 'ignored files'],
        ['clean -fX', 'ignored files'],
        ['clean -fdxen', 'ignored files'],
        ['clean -fdx -- -n', 'ignored files'],
        ['push -f -o -n', 'Commits that only the remote has'],
        ['reflog expire --all', 'reflog'],
        ['reflog delete HEAD@{1}', 'reflog'],
        ['gc --prune=now', 'gc deletes'],
        ['prune', 'prune deletes'],
        ['worktree remove --force ../x', 'worktree'],
        ['filter-branch --msg-filter cat', 'filter-branch'],
        ['config --unset user.name', 'git settings'],
        ['config unset user.name', 'git settings'],
        ['config remove-section user', 'git settings'],
        ['submodule deinit -f lib', 'submodule'],
        ['-C ../other reset --har', "Undo doesn't reach other folders"]
    ])('says what %s can lose', (text, lost) => {
        expect(effect(text).loses).toContain(lost)
    })

    it.each([
        'push',
        'push -n --force',
        'clean -fdxn',
        'clean -fd',
        'gc',
        'gc --prune',
        'gc --prune=2.weeks.ago',
        'prune -n',
        'remote remove origin',
        'reset --hard',
        'checkout -f',
        'stash clear',
        'branch -D fix',
        'rm -f a',
        'merge --abort'
    ])('says %s loses nothing while Undo works', (text) => {
        expect(effect(text).loses).toBeNull()
    })

    it.each([
        'reset --hard',
        'reset --har HEAD~1',
        'reset --merge HEAD~1',
        'restore -sRELEASE a.txt',
        'checkout -f',
        'checkout -- a',
        'checkout .',
        'checkout a.txt',
        'switch --discard-changes main',
        'restore a',
        'restore --staged --worktree a',
        'clean -fd',
        'stash drop',
        'stash clear',
        'branch -D fix',
        'branch -Df fix',
        'rm -rf a',
        'merge --abort',
        'rebase --abort'
    ])('says %s can lose work during a merge', (text) => {
        expect(effect(text, MERGING).loses).toContain("Undo can't bring them back during a merge.")
    })

    it.each([
        ['branch -f fix HEAD~1', 'Move the branch?'],
        ['branch --force fix main', 'Move the branch?'],
        ['branch -M old new', 'Replace a branch with that name?'],
        ['branch -C old new', 'Replace a branch with that name?'],
        ['branch -m -f old new', 'Replace a branch with that name?'],
        ['branch -Df fix', 'Force delete the branch?']
    ])('asks before %s during a merge', (text, title) => {
        const words = splitWords(text, { platform: 'linux' }).words.map((word) => word.value)
        const command = { ...readGitCommand(words), isShellAlias: false }

        expect(commandLoss(command, MERGING)?.title).toBe(title)
        expect(commandLoss(command, CALM)).toBeNull()
    })

    it.each([
        'branch -m old new',
        'branch -c old new',
        'branch fix',
        'restore --staged a',
        'checkout -b fix',
        'switch main',
        'clean -n',
        'reset --soft HEAD~1'
    ])('says %s loses nothing during a merge', (text) => {
        expect(effect(text, MERGING).loses).toBeNull()
    })

    it.each([
        'push -u origin main',
        'push --tags --follow-tags --atomic --no-verify -q -v --progress -n',
        'push -o ci.skip --push-option=x -ofoo origin main:other'
    ])('needs no check for %s', (text) => {
        expect(effect(text).needsPushCheck).toBe(false)
    })

    it.each([
        'push -f',
        'push origin +main',
        'push origin :fix',
        'push origin :',
        'push --all',
        'push --no-dry-run',
        'push -- +main',
        '-c remote.origin.mirror=true push'
    ])('needs a check for %s', (text) => {
        expect(effect(text).needsPushCheck).toBe(true)
    })

    it.each([
        ['add .', 'covered'],
        ['commit -m x', 'covered'],
        ['pull', 'covered'],
        ['clean -fd', 'covered'],
        ['clean -fdx', 'not-covered'],
        ['fetch', 'not-covered'],
        ['push', 'not-covered'],
        ['config a.b c', 'not-covered'],
        ['-C ../x commit', 'not-covered'],
        ['--work-tree=/x add .', 'not-covered'],
        ['stash -a', 'unknown'],
        ['clean -ffd', 'unknown'],
        ['branch -dr origin/fix', 'not-covered'],
        ['update-ref refs/heads/a b', 'unknown'],
        ['unheard-of', 'unknown']
    ])('says what Undo covers of %s', (text, undo) => {
        expect(effect(text).undo).toBe(undo)
    })

    it.each([
        ['reset --hard', CALM, 'Discards your uncommitted changes. Undo can bring them back.'],
        [
            'reset --hard',
            MERGING,
            "Discards your uncommitted changes. Undo can't bring them back during a merge."
        ],
        ['push', CALM, 'Uploads your commits to origin.'],
        ['push --force', CALM, 'Replaces the branch on origin. Commits only origin has are lost there.'],
        ['clean -fdx', CALM, "Deletes untracked and ignored files. Undo can't bring back ignored files."],
        ['stash clear', CALM, 'Drops every stash. Undo can bring them back.'],
        ['reset --hard HEAD~1', { ...CALM, hasUncommittedChanges: false }, 'Moves the current branch.'],
        ['commit -am x', CALM, 'Commits every change to tracked files.'],
        ['commit -m all a.txt', CALM, 'Commits the changes to the named files.'],
        ['commit -m a', CALM, 'Commits the staged changes.'],
        ['reset --merge', CALM, 'Moves the current branch, discards staged changes and keeps unstaged ones.'],
        ['reset --keep a', CALM, 'Moves the current branch and keeps uncommitted changes.'],
        [
            'branch -dr origin/fix',
            CALM,
            "Deletes a remote-tracking branch on this computer. Undo can't bring the branch back."
        ],
        [
            'merge --squash x',
            CALM,
            'Stages everything the other branch changed, for one commit on this branch.'
        ],
        ['restore -sSTART a', CALM, 'Discards uncommitted changes to files. Undo can bring them back.'],
        ['unheard-of', CALM, null]
    ])('explains %s', (text, situation, explanation) => {
        expect(effect(text, situation).explanation).toBe(explanation)
    })

    it.each([
        'add a',
        'commit',
        'commit --amend',
        'push',
        'pull',
        'fetch',
        'switch main',
        'checkout main',
        'merge x',
        'rebase main',
        'rebase --continue',
        'reset',
        'reset --soft HEAD~1',
        'restore a',
        'stash',
        'stash pop',
        'cherry-pick abc',
        'revert abc',
        'branch fix',
        'tag v1',
        'clean -f',
        'rm a',
        'mv a b',
        'bisect start',
        'worktree add ../x',
        'submodule update',
        'gc',
        'config a.b c'
    ])('has a sentence for %s', (text) => {
        expect(effect(text).explanation).not.toBeNull()
    })

    it('leaves the password out of a push address', () => {
        expect(effect('push -f https://ada:secret@example.com/x.git').loses).not.toContain('secret')
        expect(effect('push -f https://ada:secret@example.com/x.git').explanation).not.toContain('secret')
    })
})

describe('commandLoss of a command that moves an existing branch', () => {
    const lossOf = (text: string, situation: CommandSituation): string | null => {
        const words = splitWords(text, { platform: 'linux' }).words.map((word) => word.value)
        return commandLoss({ ...readGitCommand(words), isShellAlias: false }, situation)?.title ?? null
    }

    it.each([
        'checkout -B fix',
        'switch -C fix',
        'switch --force-create fix',
        'switch --force-c fix',
        '-C ../other checkout -B fix'
    ])('asks about %s while Undo is off or in another folder', (text) => {
        expect(lossOf(text, MERGING)).toBe('Move the branch?')
        expect(lossOf(text, CALM)).toBe(text.startsWith('-C') ? 'Move the branch?' : null)
    })

    it('reads --force of switch as discarding changes', () => {
        expect(lossOf('switch --force fix', MERGING)).toBe('Discard uncommitted changes?')
    })
})

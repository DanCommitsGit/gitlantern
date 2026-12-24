export interface GlossaryEntry {
    term: string
    explanation: string
    command?: string
}

export const GLOSSARY = {
    conflicts: {
        term: 'Conflicts',
        explanation: "Files git couldn't combine. Pick what to keep in each file, then mark it as resolved.",
        command: 'git status'
    },
    sidesInRebase: {
        term: 'Ours and theirs in a rebase',
        explanation:
            'A rebase replays your commits on top of another branch, so ours is that branch and theirs is your own commit.'
    },
    interactiveRebase: {
        term: 'Interactive rebase',
        explanation:
            'Git is making commits again, one at a time, to change some of them. It waits here until you continue or abort.',
        command: 'git rebase -i'
    },
    sidesInInteractiveRebase: {
        term: 'Ours and theirs in a rebase',
        explanation:
            'Git makes the commits again one at a time, so ours is what comes before the commit it stopped at, and theirs is that commit.'
    },
    sidesInInteractiveRebaseMerge: {
        term: 'Ours and theirs in a rebase',
        explanation:
            'Git makes the commits again one at a time, so ours is what comes before the merge it stopped at, and theirs is the branch or commit being merged.'
    },
    unstaged: {
        term: 'Unstaged',
        explanation: "Changes on your disk that you haven't picked for the next commit.",
        command: 'git diff'
    },
    staged: {
        term: 'Staged',
        explanation: "Changes you've picked for the next commit. Anything else stays out of it.",
        command: 'git add <file>'
    },
    head: {
        term: 'HEAD',
        explanation: "The commit you're on right now, usually the tip of the current branch."
    },
    reflog: {
        term: 'Reflog',
        explanation:
            'Every commit HEAD or a branch has pointed to on this computer. Use it to get back commits after a reset or a deleted branch.',
        command: 'git reflog'
    },
    ahead: {
        term: 'Ahead',
        explanation: "Commits on this branch that the upstream branch doesn't have yet.",
        command: 'git status'
    },
    behind: {
        term: 'Behind',
        explanation: "Commits on the upstream that this branch doesn't have yet.",
        command: 'git status'
    },
    summary: {
        term: 'Summary',
        explanation: 'One line saying what this commit does.',
        command: 'git commit -m "<summary>"'
    },
    description: {
        term: 'Description',
        explanation: 'Optional. More detail about why this change was made.',
        command: 'git commit -m "<summary>" -m "<description>"'
    }
} satisfies Record<string, GlossaryEntry>

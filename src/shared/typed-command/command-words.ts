export interface FlagWords {
    // Ends with = when the value is attached to the flag.
    flag: string
    description: string
    /** The next word is the flag's value. */
    takesValue?: boolean
}

/** The everyday commands, in the order to list them. */
export const COMMAND_DESCRIPTIONS: Record<string, string> = {
    add: 'Stage changes',
    am: 'Apply patches from email as commits',
    apply: 'Apply a patch to files',
    archive: 'Make a zip or tar of files from a commit',
    bisect: 'Find the commit that introduced a bug',
    blame: 'Show who last changed each line of a file',
    branch: 'List, create, rename or delete branches',
    checkout: 'Switch branches or restore files',
    'cherry-pick': 'Apply commits from another branch',
    clean: 'Delete untracked files',
    clone: 'Copy a repository',
    commit: 'Commit staged changes',
    config: 'Read or change settings',
    describe: 'Name a commit after the nearest tag',
    diff: 'Show changes',
    fetch: 'Download commits from a remote',
    'format-patch': 'Write commits as patch files',
    gc: 'Compress and clean up the repository',
    grep: 'Search the contents of files',
    init: 'Create a repository',
    log: 'Show commit history',
    'ls-files': 'List files in the index and working tree',
    'ls-remote': 'List the branches and tags on a remote',
    merge: 'Merge another branch into the current one',
    mergetool: 'Resolve conflicts in a merge tool',
    mv: 'Move or rename files',
    notes: 'Add notes to commits',
    pull: 'Fetch from a remote and merge or rebase',
    push: 'Upload commits to a remote',
    'range-diff': 'Compare two versions of a series of commits',
    rebase: 'Replay commits on another base',
    reflog: 'Show where HEAD and branches have been',
    remote: 'Add, rename or remove remotes',
    reset: 'Move the branch or unstage files',
    restore: 'Discard or unstage changes to files',
    revert: 'Make a commit that undoes another commit',
    'rev-parse': 'Show the hash a name stands for',
    rm: 'Delete files and stage the deletion',
    shortlog: 'Summarize commits by author',
    show: 'Show a commit, tag or file',
    'sparse-checkout': 'Keep only some folders in the working tree',
    stash: 'Set changes aside',
    status: 'Show staged, unstaged and untracked files',
    submodule: 'Manage repositories inside this repository',
    switch: 'Switch branches',
    tag: 'List, create or delete tags',
    worktree: 'Check out more branches in other folders'
}

/** The common flags of a command, or of a command and subcommand, in the order to list them. */
export const COMMON_FLAGS: Record<string, FlagWords[]> = {
    add: [
        { flag: '--all', description: 'Stage all changes, including untracked files' },
        { flag: '--patch', description: 'Choose which parts to stage' },
        { flag: '--update', description: 'Stage changes to tracked files only' },
        { flag: '--force', description: 'Add ignored files too' },
        { flag: '--dry-run', description: 'Show what would be staged' }
    ],
    branch: [
        { flag: '-d', description: 'Delete a merged branch' },
        { flag: '-D', description: 'Delete a branch even if not merged' },
        { flag: '-m', description: 'Rename a branch' },
        { flag: '--all', description: 'List local and remote-tracking branches' },
        { flag: '--remotes', description: 'List or delete remote-tracking branches' },
        { flag: '-vv', description: 'List with last commit and upstream' },
        { flag: '--set-upstream-to=', description: 'Set the upstream branch' },
        { flag: '--unset-upstream', description: 'Remove the upstream branch' },
        { flag: '--merged', description: 'List merged branches' },
        { flag: '--show-current', description: 'Show the current branch name' }
    ],
    checkout: [
        { flag: '-b', description: 'Create a branch and switch to it', takesValue: true },
        { flag: '-B', description: 'Create or reset a branch and switch to it', takesValue: true },
        { flag: '--detach', description: 'Check out a commit without a branch' },
        { flag: '--track', description: 'Set the upstream of the new branch' },
        { flag: '--force', description: 'Switch and discard local changes' },
        { flag: '--ours', description: 'Take our side of a conflicted file' },
        { flag: '--theirs', description: 'Take their side of a conflicted file' }
    ],
    'cherry-pick': [
        { flag: '--continue', description: 'Continue after resolving conflicts' },
        { flag: '--abort', description: 'Cancel and go back to where you started' },
        { flag: '--skip', description: 'Skip the current commit' },
        { flag: '--no-commit', description: 'Apply changes without committing' },
        { flag: '-x', description: 'Note the original commit in the message' },
        { flag: '--mainline', description: 'Pick a merge commit relative to this parent', takesValue: true }
    ],
    clean: [
        { flag: '--dry-run', description: 'Show what would be deleted' },
        { flag: '--force', description: 'Delete untracked files' },
        { flag: '-d', description: 'Include untracked folders' },
        { flag: '-x', description: 'Include ignored files' },
        { flag: '-X', description: 'Delete only ignored files' },
        { flag: '--interactive', description: 'Choose what to delete' }
    ],
    clone: [
        { flag: '--depth=', description: 'Download only the newest commits' },
        { flag: '--branch', description: 'Check out this branch', takesValue: true },
        { flag: '--recurse-submodules', description: 'Clone submodules too' },
        { flag: '--single-branch', description: 'Download one branch only' },
        { flag: '--filter=', description: 'Download some objects only when needed' },
        { flag: '--bare', description: 'Clone without a working tree' }
    ],
    commit: [
        { flag: '-m', description: 'Give the commit message', takesValue: true },
        { flag: '--amend', description: 'Replace the last commit' },
        { flag: '--all', description: 'Stage changes to tracked files first' },
        { flag: '--no-edit', description: 'Keep the message as it is' },
        { flag: '--no-verify', description: 'Skip hooks' },
        { flag: '--signoff', description: 'Add a Signed-off-by line' },
        { flag: '--fixup=', description: 'Make a fixup of an earlier commit' },
        { flag: '--allow-empty', description: 'Commit with no changes' }
    ],
    diff: [
        { flag: '--staged', description: 'Show staged changes' },
        { flag: '--stat', description: 'Show a summary of changed files' },
        { flag: '--name-only', description: 'Show only file names' },
        { flag: '--name-status', description: 'Show file names and how they changed' },
        { flag: '--ignore-all-space', description: 'Ignore whitespace changes' },
        { flag: '--word-diff', description: 'Show changed words' }
    ],
    fetch: [
        { flag: '--prune', description: 'Remove remote-tracking branches deleted on the remote' },
        { flag: '--all', description: 'Fetch from every remote' },
        { flag: '--tags', description: 'Fetch all tags' },
        { flag: '--depth=', description: 'Limit how much history to download' },
        { flag: '--unshallow', description: 'Download the full history' }
    ],
    init: [
        { flag: '--initial-branch=', description: 'Name the first branch' },
        { flag: '--bare', description: 'Create a repository without a working tree' }
    ],
    log: [
        { flag: '--oneline', description: 'One line for each commit' },
        { flag: '--graph', description: 'Draw the branch graph' },
        { flag: '--all', description: 'Include all branches and tags' },
        { flag: '--stat', description: 'Show a summary of changed files' },
        { flag: '--patch', description: 'Show the changes in each commit' },
        { flag: '--decorate', description: 'Show branch and tag names' },
        { flag: '--author=', description: 'Commits by this author' },
        { flag: '--grep=', description: 'Commits whose message matches' },
        { flag: '--since=', description: 'Commits newer than a date' },
        { flag: '--max-count=', description: 'Limit the number of commits' },
        { flag: '--follow', description: 'Follow a file through renames' }
    ],
    merge: [
        { flag: '--no-ff', description: 'Always make a merge commit' },
        { flag: '--ff-only', description: 'Merge only if no merge commit is needed' },
        { flag: '--squash', description: 'Stage the changes as one, without merging' },
        { flag: '--abort', description: 'Cancel a merge with conflicts' },
        { flag: '--continue', description: 'Finish after resolving conflicts' },
        { flag: '--no-commit', description: 'Merge without committing' },
        { flag: '--no-edit', description: 'Keep the message as it is' }
    ],
    pull: [
        { flag: '--rebase', description: 'Rebase your commits instead of merging' },
        { flag: '--ff-only', description: 'Pull only if no merge commit is needed' },
        { flag: '--no-rebase', description: 'Merge the pulled commits' },
        { flag: '--autostash', description: 'Stash changes and restore them afterwards' },
        { flag: '--prune', description: 'Remove remote-tracking branches deleted on the remote' },
        { flag: '--tags', description: 'Fetch all tags' }
    ],
    push: [
        { flag: '--set-upstream', description: 'Push and set the upstream branch' },
        { flag: '--force-with-lease', description: 'Force push only if nobody else has pushed' },
        { flag: '--force', description: 'Overwrite the remote branch' },
        { flag: '--tags', description: 'Push all tags' },
        { flag: '--follow-tags', description: 'Push annotated tags of the pushed commits' },
        { flag: '--delete', description: 'Delete a branch or tag on the remote' },
        { flag: '--dry-run', description: 'Show what would be pushed' },
        { flag: '--no-verify', description: 'Skip hooks' }
    ],
    rebase: [
        { flag: '--interactive', description: 'Choose what to do with each commit' },
        { flag: '--continue', description: 'Continue after resolving conflicts' },
        { flag: '--abort', description: 'Cancel and go back to where you started' },
        { flag: '--skip', description: 'Skip the current commit' },
        { flag: '--onto', description: 'Move commits onto another base', takesValue: true },
        { flag: '--autosquash', description: 'Apply fixup and squash commits' },
        { flag: '--autostash', description: 'Stash changes and restore them afterwards' },
        { flag: '--rebase-merges', description: 'Keep merge commits' },
        { flag: '--update-refs', description: 'Move branches that point at rebased commits' }
    ],
    reset: [
        { flag: '--soft', description: 'Move the branch and keep changes staged' },
        { flag: '--mixed', description: 'Move the branch and unstage changes' },
        { flag: '--hard', description: 'Move the branch and discard changes' },
        { flag: '--keep', description: 'Move the branch and keep local changes' }
    ],
    restore: [
        { flag: '--staged', description: 'Unstage changes' },
        { flag: '--worktree', description: 'Restore the working tree' },
        { flag: '--source=', description: 'Restore from this commit' },
        { flag: '--patch', description: 'Choose which parts to restore' },
        { flag: '--ours', description: 'Take our side of a conflicted file' },
        { flag: '--theirs', description: 'Take their side of a conflicted file' }
    ],
    revert: [
        { flag: '--continue', description: 'Continue after resolving conflicts' },
        { flag: '--abort', description: 'Cancel and go back to where you started' },
        { flag: '--skip', description: 'Skip the current commit' },
        { flag: '--no-commit', description: 'Apply changes without committing' },
        { flag: '--no-edit', description: 'Keep the default message' },
        { flag: '--mainline', description: 'Revert a merge commit relative to this parent', takesValue: true }
    ],
    rm: [
        { flag: '--cached', description: 'Stop tracking but keep the file' },
        { flag: '-r', description: 'Delete folders' },
        { flag: '--force', description: 'Delete even with changes' },
        { flag: '--dry-run', description: 'Show what would be deleted' }
    ],
    show: [
        { flag: '--stat', description: 'Show a summary of changed files' },
        { flag: '--name-only', description: 'Show only file names' },
        { flag: '--name-status', description: 'Show file names and how they changed' },
        { flag: '--oneline', description: 'Show the commit on one line' }
    ],
    'stash push': [
        { flag: '--message', description: 'Name the stash', takesValue: true },
        { flag: '--include-untracked', description: 'Stash untracked files too' },
        { flag: '--staged', description: 'Stash only staged changes' },
        { flag: '--keep-index', description: 'Keep staged changes in place' },
        { flag: '--patch', description: 'Choose which parts to stash' },
        { flag: '--all', description: 'Stash untracked and ignored files too' }
    ],
    status: [
        { flag: '--short', description: 'Short output' },
        { flag: '--branch', description: 'Show the branch in short output' },
        { flag: '--ignored', description: 'Show ignored files too' },
        { flag: '--untracked-files=', description: 'Choose how to show untracked files' }
    ],
    switch: [
        { flag: '-c', description: 'Create a branch and switch to it', takesValue: true },
        { flag: '-C', description: 'Create or reset a branch and switch to it', takesValue: true },
        { flag: '--detach', description: 'Switch to a commit without a branch' },
        { flag: '--track', description: 'Set the upstream of the new branch' },
        { flag: '--discard-changes', description: 'Switch and discard local changes' },
        { flag: '--merge', description: 'Carry local changes over by merging' }
    ],
    tag: [
        { flag: '-a', description: 'Make an annotated tag' },
        { flag: '-m', description: 'Give the tag message', takesValue: true },
        { flag: '-d', description: 'Delete a tag' },
        { flag: '--list', description: 'List tags that match a pattern' },
        { flag: '--force', description: 'Replace an existing tag' }
    ]
}

/** The subcommands of a command, with a line for each. */
export const SUBCOMMAND_DESCRIPTIONS: Record<string, Record<string, string>> = {
    stash: {
        push: 'Stash changes',
        pop: 'Apply a stash and remove it',
        apply: 'Apply a stash and keep it',
        list: 'List stashes',
        show: 'Show the changes in a stash',
        drop: 'Delete a stash',
        branch: 'Make a branch from a stash',
        clear: 'Delete all stashes'
    },
    remote: {
        add: 'Add a remote',
        rename: 'Rename a remote',
        remove: 'Remove a remote',
        'set-url': 'Change the URL of a remote',
        show: 'Show details of a remote',
        prune: 'Remove remote-tracking branches deleted on the remote',
        'get-url': 'Show the URL of a remote',
        'set-head': 'Set the default branch of a remote',
        'set-branches': 'Choose which branches to fetch',
        update: 'Fetch from remotes'
    },
    bisect: {
        start: 'Start searching',
        good: 'Mark a commit without the bug',
        bad: 'Mark a commit with the bug',
        skip: 'Skip a commit that cannot be tested',
        reset: 'Stop and go back',
        log: 'Show the marks so far',
        run: 'Search by running a script'
    },
    worktree: {
        add: 'Make a worktree for a branch',
        list: 'List worktrees',
        remove: 'Delete a worktree',
        move: 'Move a worktree',
        prune: 'Forget worktrees whose folders are gone',
        lock: 'Keep a worktree from being pruned',
        unlock: 'Allow a worktree to be pruned',
        repair: 'Fix links after moving folders'
    },
    submodule: {
        add: 'Add a submodule',
        update: 'Check out the recorded commits',
        init: 'Register submodules in the config',
        status: 'Show the commit of each submodule',
        sync: 'Update submodule URLs from .gitmodules',
        foreach: 'Run a command in each submodule',
        deinit: 'Unregister a submodule'
    },
    notes: {
        add: 'Add a note to a commit',
        show: 'Show the note on a commit',
        list: 'List notes',
        edit: 'Edit a note',
        append: 'Add text to a note',
        copy: 'Copy a note to another commit',
        remove: 'Remove a note',
        merge: 'Merge notes from another ref',
        prune: 'Remove notes on commits that are gone'
    },
    'sparse-checkout': {
        set: 'Choose the folders to keep',
        add: 'Keep more folders',
        list: 'List the folders kept',
        reapply: 'Apply the folder choice again',
        disable: 'Bring back all files',
        init: 'Turn on sparse checkout'
    },
    reflog: {
        show: 'Show where a ref has been',
        expire: 'Remove old entries',
        delete: 'Delete entries',
        exists: 'Check whether a ref has a reflog'
    }
}

/** The values to offer after `--flag=`. */
export const FLAG_CHOICES: Record<string, string[]> = {
    '--decorate': ['short', 'full', 'auto', 'no'],
    '--conflict': ['merge', 'diff3', 'zdiff3'],
    '--untracked-files': ['no', 'normal', 'all']
}

// The `git commit` options the commit form offers. The main process accepts only these.

export interface CommitOptionDefinition {
    // The flag, such as "--signoff", or the environment variable it sets.
    name: string
    label: string
    // Other spellings that find it in the search, such as "-s" for "--signoff".
    aliases?: string[]
    common?: boolean
    takesValue?: boolean
    placeholder?: string
    // Trailers can be added more than once.
    repeatable?: boolean
    // Set as an environment variable instead of passed as a flag.
    environment?: boolean
    // The value is a date that git reads, shown under the field as the date git understood.
    date?: boolean
    // Added as `--trailer=<name>: <value>`, such as "Co-authored-by: Name <email>".
    trailer?: boolean
    // The value is a person, and the field suggests people who committed to the repository.
    person?: boolean
}

export interface CommitOption {
    name: string
    value?: string
}

export const FIXUP_KINDS = ['fixup', 'squash'] as const
export type FixupKind = (typeof FIXUP_KINDS)[number]

// A `git commit --fixup` or `--squash` commit, which `git rebase --autosquash` folds into the commit it names.
export interface CommitFixup {
    kind: FixupKind
    commitHash: string
}

export interface CommitRequest {
    summary: string
    description: string
    amend: boolean
    // With amend, keeps the last commit's message as it is instead of replacing it with the summary and description.
    keepMessage: boolean
    options: CommitOption[]
    // Git writes the summary of a fixup or squash commit. A fixup commit has no description, and a squash commit
    // takes the description.
    fixup?: CommitFixup
}

export const COMMITTER_DATE = 'GIT_COMMITTER_DATE'

export const COMMIT_OPTION_DEFINITIONS: CommitOptionDefinition[] = [
    { name: '--signoff', label: 'Sign off', aliases: ['-s'], common: true },
    { name: '--no-verify', label: 'Skip hooks', aliases: ['-n'], common: true },
    { name: '-S', label: 'Sign with your key', common: true },
    {
        name: '--author',
        label: 'Author',
        common: true,
        takesValue: true,
        placeholder: 'Name <email>',
        person: true
    },
    {
        name: 'Co-authored-by',
        label: 'Co-author',
        common: true,
        takesValue: true,
        placeholder: 'Name <email>',
        repeatable: true,
        trailer: true,
        person: true
    },
    { name: '--date', label: 'Date', common: true, takesValue: true, date: true },
    {
        name: '--trailer',
        label: 'Trailer',
        common: true,
        takesValue: true,
        placeholder: 'Key: value',
        repeatable: true
    },
    { name: '--reset-author', label: 'Reset author', common: true },
    { name: COMMITTER_DATE, label: 'Committer date', takesValue: true, environment: true, date: true },
    { name: '--allow-empty', label: 'Allow empty' },
    { name: '--allow-empty-message', label: 'Allow empty message' },
    { name: '--gpg-sign', label: 'Sign with key ID', takesValue: true },
    { name: '--no-gpg-sign', label: "Don't sign" },
    {
        name: '--cleanup',
        label: 'Clean up message',
        takesValue: true,
        placeholder: 'strip, whitespace, verbatim, scissors or default'
    },
    { name: '--no-post-rewrite', label: 'Skip post-rewrite hook' },
    { name: '--quiet', label: 'Quiet', aliases: ['-q'] },
    { name: '--dry-run', label: 'Dry run' }
]

const WRITE_MESSAGE_IN_FORM = "Can't be used here. Write the message in the form instead."
const STAGE_IN_FILE_LIST = "Can't be used here. Stage the files in the file list instead."

// Flags `git commit` documents that the form can't offer, and the reason shown when one is searched for.
export const REFUSED_COMMIT_FLAGS: Record<string, string> = {
    '-m': WRITE_MESSAGE_IN_FORM,
    '--message': WRITE_MESSAGE_IN_FORM,
    '-F': WRITE_MESSAGE_IN_FORM,
    '--file': WRITE_MESSAGE_IN_FORM,
    '-c': WRITE_MESSAGE_IN_FORM,
    '--reedit-message': WRITE_MESSAGE_IN_FORM,
    '-C': WRITE_MESSAGE_IN_FORM,
    '--reuse-message': WRITE_MESSAGE_IN_FORM,
    '-t': WRITE_MESSAGE_IN_FORM,
    '--template': WRITE_MESSAGE_IN_FORM,
    '--fixup': "Can't be used here. Right-click a commit in History and choose Fixup commit for … instead.",
    '--squash': "Can't be used here. Right-click a commit in History and choose Squash commit for … instead.",
    '-e': WRITE_MESSAGE_IN_FORM,
    '--edit': WRITE_MESSAGE_IN_FORM,
    '--no-edit': WRITE_MESSAGE_IN_FORM,
    '--amend': 'Tick Amend last commit instead.',
    '-a': STAGE_IN_FILE_LIST,
    '--all': STAGE_IN_FILE_LIST,
    '-i': STAGE_IN_FILE_LIST,
    '--include': STAGE_IN_FILE_LIST,
    '-o': STAGE_IN_FILE_LIST,
    '--only': STAGE_IN_FILE_LIST,
    '-p': STAGE_IN_FILE_LIST,
    '--patch': STAGE_IN_FILE_LIST,
    '--interactive': STAGE_IN_FILE_LIST,
    '--pathspec-from-file': STAGE_IN_FILE_LIST,
    '--pathspec-file-nul': STAGE_IN_FILE_LIST
}

// The git flag this option adds to the command.
export function commitOptionFlag(definition: CommitOptionDefinition): string {
    return definition.trailer ? '--trailer' : definition.name
}

export function commitOptionDefinition(name: string): CommitOptionDefinition | undefined {
    return COMMIT_OPTION_DEFINITIONS.find((definition) => definition.name === name)
}

export function hasCommitOption(options: CommitOption[], name: string): boolean {
    return options.some((option) => option.name === name)
}

// A dry run commits nothing, so the form keeps what was entered.
export function isDryRun(request: CommitRequest): boolean {
    return hasCommitOption(request.options, '--dry-run')
}

export interface LastCommit {
    shortHash: string
    summary: string
    description: string
    // A remote that already has this commit, such as "origin"; null when none does.
    pushedTo: string | null
}

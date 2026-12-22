/** The ways of rewriting a commit. */
export const REWRITE_KINDS = ['reword', 'squash'] as const

export type RewriteKind = (typeof REWRITE_KINDS)[number]

/** Why a commit can't be rewritten. */
export type RewriteBlock = 'not-on-current-branch' | 'first-commit' | 'merge-commit' | 'shared-parent'

/** The reasons that read the same on every branch. */
export const REWRITE_BLOCK_REASONS: Record<Exclude<RewriteBlock, 'not-on-current-branch'>, string> = {
    'first-commit': 'The first commit has no commit before it',
    'merge-commit': "A merge commit can't be squashed",
    'shared-parent': 'Another commit also builds on the previous commit'
}

import type { DiffViewMode } from '../../shared/settings'

export const DIFF_VIEW_LABELS: Record<DiffViewMode, string> = {
    unified: 'Unified',
    split: 'Split',
    words: 'Words'
}

// Below this diff pane width, Split shows as Unified.
export const SPLIT_MIN_WIDTH = 700

// Below this diff pane width, the diff options move into an Options menu.
export const DIFF_OPTIONS_INLINE_MIN_WIDTH = 760

export const IGNORE_WHITESPACE_LABEL = 'Ignore whitespace'

export const PATCH_BLOCKED_BY_WHITESPACE = `Turn off ${IGNORE_WHITESPACE_LABEL} to use this. Git can't apply part of a diff that ignores whitespace.`

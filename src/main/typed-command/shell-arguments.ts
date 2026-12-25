import { SAFETY_SETTINGS } from '../git/run-git'

// Holds the typed text, which stays off the command line: on Windows, git's sh halves backslashes in an argument.
export const TYPED_TEXT_VARIABLE = 'GITLANTERN_TYPED_TEXT'

// Git sets GIT_DIR, GIT_WORK_TREE and GIT_PREFIX for a shell alias in a linked worktree.
// GIT_CONFIG_PARAMETERS holds the alias itself, so it is replaced with the safety settings alone.
// The text is evaluated by a shell named `sh`, so that the shell's error messages don't quote the alias.
const ALIAS = [
    'unset GIT_DIR GIT_WORK_TREE GIT_PREFIX',
    `export GIT_CONFIG_PARAMETERS="${SAFETY_SETTINGS.map((setting) => `'${setting}'`).join(' ')}"`,
    `exec sh -c 'typed_text=$${TYPED_TEXT_VARIABLE}; unset ${TYPED_TEXT_VARIABLE}; eval "$typed_text"' sh`
].join('; ')

/** The git arguments that run the text in TYPED_TEXT_VARIABLE with git's own shell, from the top folder. */
export const SHELL_ARGUMENTS = ['-c', `alias.gitlantern-typed=!${ALIAS}`, 'gitlantern-typed']

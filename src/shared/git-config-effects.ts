import type { ConfigEffect } from './git-config'

interface EffectRule {
    pattern: RegExp
    effect: ConfigEffect
}

/**
 * The first rule whose pattern matches the lower case key sets its effect. Patterns also match a documented key's
 * placeholders, such as `remote.<name>.url`.
 */
const EFFECT_RULES: readonly EffectRule[] = [
    {
        effect: 'command-line-only',
        pattern: new RegExp(
            '^(' +
                [
                    'advice',
                    'alias',
                    'color',
                    'column',
                    'completion',
                    'pager',
                    'help',
                    'man',
                    'browser',
                    'instaweb',
                    'gitweb',
                    'gui',
                    'guitool',
                    'gitcvs',
                    'sendemail',
                    'imap',
                    'interactive',
                    'add\\.interactive',
                    'am',
                    'mailinfo',
                    'format',
                    'fastimport',
                    'showbranch',
                    'tar',
                    'uploadarchive',
                    'receive',
                    'uploadpack',
                    'difftool',
                    'mergetool'
                ].join('|') +
                ')\\.'
        )
    },
    {
        effect: 'command-line-only',
        pattern:
            /^(core\.(pager|editor)|sequence\.editor|web\.browser|diff\.(tool|guitool)|merge\.(tool|guitool)|push\.autosetupremote)$/
    },
    {
        effect: 'changes-gitlantern',
        pattern: new RegExp(
            '^(' +
                [
                    'add',
                    'apply',
                    'attr',
                    'author',
                    'bitmappseudomerge',
                    'blame',
                    'branch',
                    'bundle',
                    'checkout',
                    'clean',
                    'clone',
                    'commit',
                    'commitgraph',
                    'committer',
                    'core',
                    'credential',
                    'credentialcache',
                    'credentialstore',
                    'diff',
                    'extensions',
                    'feature',
                    'fetch',
                    'filter',
                    'fsck',
                    'fsmonitor',
                    'gc',
                    'gpg',
                    'grep',
                    'hook',
                    'http',
                    'i18n',
                    'include',
                    'includeif',
                    'index',
                    'init',
                    'log',
                    'lsrefs',
                    'mailmap',
                    'maintenance',
                    'merge',
                    'notes',
                    'pack',
                    'pretty',
                    'promisor',
                    'protocol',
                    'pull',
                    'push',
                    'rebase',
                    'reftable',
                    'remote',
                    'remotes',
                    'repack',
                    'replay',
                    'repo',
                    'rerere',
                    'revert',
                    'safe',
                    'sendpack',
                    'sequence',
                    'sideband',
                    'sparse',
                    'splitindex',
                    'ssh',
                    'stash',
                    'status',
                    'submodule',
                    'survey',
                    'tag',
                    'trace2',
                    'trailer',
                    'transfer',
                    'uploadpackfilter',
                    'url',
                    'user',
                    'versionsort',
                    'web',
                    'windows',
                    'worktree'
                ].join('|') +
                ')\\.'
        )
    }
]

/** What changing `key` does. A key no rule names, such as one an add-on made up, counts as 'changes-gitlantern', meaning GitLantern may use the setting. */
export function configEffectOf(key: string): ConfigEffect {
    const lowerCaseKey = key.toLowerCase()
    return EFFECT_RULES.find((rule) => rule.pattern.test(lowerCaseKey))?.effect ?? 'changes-gitlantern'
}

/** True when a rule names `key`, as opposed to `configEffectOf` falling back to its default. */
export function hasEffectRule(key: string): boolean {
    const lowerCaseKey = key.toLowerCase()
    return EFFECT_RULES.some((rule) => rule.pattern.test(lowerCaseKey))
}

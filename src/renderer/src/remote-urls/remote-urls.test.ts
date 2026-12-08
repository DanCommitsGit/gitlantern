import { describe, expect, it } from 'vitest'
import { readRemoteUrl, readWithRule } from './read-remote-url'
import { ruleProblem } from './rule-problem'
import { shortRemoteUrls } from './short-remote-urls'
import { simpleFieldsOf, simpleRuleExpression } from './simple-rule'

describe('readRemoteUrl', () => {
    it.each([
        ['https://github.com/dan/gitlantern.git', 'GitHub', 'dan', 'gitlantern'],
        ['git@github.com:dan/gitlantern.git', 'GitHub', 'dan', 'gitlantern'],
        ['ssh://git@github.com:22/dan/gitlantern', 'GitHub', 'dan', 'gitlantern'],
        ['https://name:token@gitlab.com/group/sub/tool.git/', 'GitLab', 'group/sub', 'tool'],
        ['https://git.sr.ht/~dan/notes', 'SourceHut', '~dan', 'notes'],
        ['https://team@dev.azure.com/team/app/_git/web', 'Azure DevOps', 'team/app', 'web'],
        ['git@ssh.dev.azure.com:v3/team/app/web', 'Azure DevOps', 'team/app', 'web'],
        ['https://example.com/repo.git', 'example.com', null, 'repo'],
        ['git@example.com:team/repo.git', 'example.com', 'team', 'repo'],
        ['../demo-backup.git', null, null, 'demo-backup'],
        ['C:\\repos\\site.git', null, 'repos', 'site'],
        ['file:///srv/git/site.git', null, 'git', 'site']
    ])('reads %s', (url, site, owner, repository) => {
        expect(readRemoteUrl(url, [])).toEqual({ site, owner, repository })
    })

    it("can't read a URL without a repository name", () => {
        expect(readRemoteUrl('https://example.com/', [])).toBeNull()
        expect(readRemoteUrl('..', [])).toBeNull()
    })

    it("tries the user's rules before the known sites", () => {
        const rules = [
            { name: 'Mirror', expression: simpleRuleExpression({ host: 'github.com', path: '{repo}' }) }
        ]

        expect(readRemoteUrl('https://github.com/site', rules)).toEqual({
            site: 'Mirror',
            owner: null,
            repository: 'site'
        })
    })

    it('skips a rule that is not a valid expression or has no repo group', () => {
        expect(readWithRule({ name: 'Broken', expression: '(' }, 'https://x.com/a/b')).toBeNull()
        expect(readWithRule({ name: 'No repo', expression: 'x\\.com' }, 'https://x.com/a/b')).toBeNull()
    })
})

describe('simple rules', () => {
    it('reads URLs on the host with the path pattern', () => {
        const rule = {
            name: 'Work',
            expression: simpleRuleExpression({ host: 'git.work.com', path: 'scm/{owner}/{repo}' })
        }

        expect(readWithRule(rule, 'https://git.work.com/scm/web/site.git')).toEqual({
            site: 'Work',
            owner: 'web',
            repository: 'site'
        })
        expect(readWithRule(rule, 'https://gitXwork.com/scm/web/site.git')).toBeNull()
    })

    it('gets the host and path back from an expression they wrote', () => {
        const fields = { host: 'git.work.com', path: 'scm/{owner}/{repo}' }

        expect(simpleFieldsOf(simpleRuleExpression(fields))).toEqual(fields)
    })

    it('gets nothing back from a hand-written expression', () => {
        expect(simpleFieldsOf('^.*work\\.com/(?<repo>[^/]+)$')).toBeNull()
        expect(
            simpleFieldsOf(simpleRuleExpression({ host: 'a.com', path: '{repo}' }).replace('a', '(a|b)'))
        ).toBeNull()
    })
})

describe('ruleProblem', () => {
    const simple = (host: string, path: string): string => simpleRuleExpression({ host, path })

    it.each([
        [{ name: ' ', expression: simple('a.com', '{repo}') }, 'Give the site a name.'],
        [{ name: 'A', expression: simple('', '{repo}') }, 'Add the host.'],
        [{ name: 'A', expression: simple('a.com', '{owner}') }, 'Add {repo} to the path.'],
        [{ name: 'A', expression: '(' }, "This isn't a valid regular expression."],
        [{ name: 'A', expression: 'a\\.com/(?<owner>.+)' }, 'Add (?<repo>…) around the repository name.'],
        [{ name: 'A', expression: simple('a.com', '{repo}') }, null],
        [{ name: 'A', expression: 'a\\.com/(?<repo>.+)' }, null]
    ])('finds the problem with %o', (rule, problem) => {
        expect(ruleProblem(rule)).toBe(problem)
    })
})

describe('shortRemoteUrls', () => {
    it('shows the owner only on remotes whose repositories share a name, and null for unreadable URLs', () => {
        const urls = shortRemoteUrls(
            [
                { name: 'origin', url: 'https://github.com/dan/gitlantern.git' },
                { name: 'upstream', url: 'git@gitlab.com:team/GitLantern.git' },
                { name: 'docs', url: 'https://github.com/dan/site' },
                { name: 'backup', url: '../demo-backup.git' },
                { name: 'odd', url: 'https://example.com/' }
            ],
            []
        )

        expect(Object.fromEntries(urls)).toEqual({
            origin: 'GitHub · dan/gitlantern',
            upstream: 'GitLab · team/GitLantern',
            docs: 'GitHub · site',
            backup: 'demo-backup',
            odd: null
        })
    })
})

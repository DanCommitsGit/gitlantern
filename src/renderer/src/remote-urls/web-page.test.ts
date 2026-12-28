import { describe, expect, it } from 'vitest'
import { simpleRuleExpression } from './simple-rule'
import { remoteWebPage } from './web-page'

const pageOf = (url: string, connectionUrl = url): ReturnType<typeof remoteWebPage> =>
    remoteWebPage({ url, connectionUrl }, [])

describe('remoteWebPage', () => {
    it.each([
        ['git@github.com:git/git.git', 'GitHub', 'https://github.com/git/git'],
        ['https://github.com/git/git', 'GitHub', 'https://github.com/git/git'],
        ['ssh://git@ssh.github.com:443/git/git.git', 'GitHub', 'https://github.com/git/git'],
        ['git@github.com:d3/d3.wiki.git', 'GitHub', 'https://github.com/d3/d3/wiki'],
        ['ssh://git@altssh.gitlab.com:443/group/tool.git', 'GitLab', 'https://gitlab.com/group/tool'],
        ['git@bitbucket.org:atlassian/aui.git', 'Bitbucket', 'https://bitbucket.org/atlassian/aui'],
        ['git@git.sr.ht:~sircmpwn/scdoc', 'SourceHut', 'https://git.sr.ht/~sircmpwn/scdoc'],
        ['git@hf.co:openai-community/gpt2', 'Hugging Face', 'https://huggingface.co/openai-community/gpt2'],
        [
            'git@ssh.dev.azure.com:v3/org/project/app',
            'Azure DevOps',
            'https://dev.azure.com/org/project/_git/app'
        ],
        [
            'org@vs-ssh.visualstudio.com:v3/org/My%20Project/app',
            'Azure DevOps',
            'https://dev.azure.com/org/My%20Project/_git/app'
        ],
        [
            'https://org.visualstudio.com/project/_git/app',
            'Azure DevOps',
            'https://org.visualstudio.com/project/_git/app'
        ],
        [
            'git://git.kernel.org/pub/scm/git/git.git',
            'git.kernel.org',
            'https://git.kernel.org/pub/scm/git/git.git'
        ],
        [
            'https://bitbucket.company.com/scm/PROJ/repo.git',
            'bitbucket.company.com',
            'https://bitbucket.company.com/projects/PROJ/repos/repo'
        ],
        [
            'ssh://git@bitbucket.company.com:7999/~ada/repo.git',
            'bitbucket.company.com',
            'https://bitbucket.company.com/users/ada/repos/repo'
        ],
        [
            'ssh://git-codecommit.us-east-2.amazonaws.com/v1/repos/Demo',
            'AWS',
            'https://us-east-2.console.aws.amazon.com/codesuite/codecommit/repositories/Demo/browse'
        ],
        [
            'ssh://git@git.company.com:2222/team/app.git',
            'git.company.com',
            'https://git.company.com/team/app'
        ],
        [
            'http://git.company.com:8080/team/app.git',
            'git.company.com',
            'http://git.company.com:8080/team/app'
        ],
        [
            'git@git.company.com:team/odd#name?.git',
            'git.company.com',
            'https://git.company.com/team/odd%23name%3F'
        ]
    ])('finds the page of %s', (url, site, address) => {
        expect(pageOf(url)).toEqual({ site, address })
    })

    it.each([
        'https://user:token@github.com/git/git.git',
        'https://user:pa@ss@github.com/git/git.git',
        'ssh://user:secret@github.com/git/git.git'
    ])('leaves every part of the user name and password of %s out', (url) => {
        expect(pageOf(url)).toEqual({ site: 'GitHub', address: 'https://github.com/git/git' })
    })

    it.each([
        'C:\\repos\\demo',
        '../demo.git',
        '/srv/git/demo.git',
        'file:///srv/git/demo.git',
        '\\\\server\\share\\demo',
        'codecommit::us-east-1://demo',
        'ftp://example.com/demo.git',
        'https://example.com/'
    ])('finds no page for %s', (url) => {
        expect(pageOf(url)).toBeNull()
    })

    it('reads the address git connects to, not the shortcut in the URL', () => {
        expect(pageOf('gh:git/git', 'git@github.com:git/git')).toEqual({
            site: 'GitHub',
            address: 'https://github.com/git/git'
        })
    })

    const rule = {
        name: 'Work',
        expression: simpleRuleExpression({ host: 'git.company.com', path: '{owner}/{repo}' })
    }

    it("names the site after the user's rule that matches", () => {
        expect(remoteWebPage(remoteOf('git@git.company.com:team/app.git'), [rule])).toEqual({
            site: 'Work',
            address: 'https://git.company.com/team/app'
        })
    })

    it("uses a rule's web page as the address", () => {
        const withWebPage = { ...rule, webPage: 'https://code.company.com/{owner}/-/{repo}' }
        expect(remoteWebPage(remoteOf('git@git.company.com:team/app.git'), [withWebPage])).toEqual({
            site: 'Work',
            address: 'https://code.company.com/team/-/app'
        })
    })

    it('finds no page when the web page of a rule is not a web address', () => {
        const withWebPage = { ...rule, webPage: 'file:///{repo}' }
        expect(remoteWebPage(remoteOf('git@git.company.com:team/app.git'), [withWebPage])).toBeNull()
    })
})

function remoteOf(url: string): { url: string; connectionUrl: string } {
    return { url, connectionUrl: url }
}

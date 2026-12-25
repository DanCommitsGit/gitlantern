import { describe, expect, it } from 'vitest'
import { cleanPastedText } from './clean-pasted-text'

describe('cleanPastedText', () => {
    it.each([
        ['  git log --all  ', 'git log --all'],
        ['git log #1', 'git log #1'],
        ['$ git status', 'git status'],
        ['> git status\n% git log', 'git status && git log'],
        ['# git status\ngit log', 'git log'],
        ["# Don't skip\n\ngit add .\n\ngit push\n", 'git add . && git push'],
        ['```bash\ngit add .\r\ngit push\r\n```', 'git add . && git push'],
        ['git log \\\n    --all', 'git log --all'],
        ["git add . # don't stage more\ngit push", 'git add . && git push'],
        ['git add src\\', 'git add src\\'],
        ['git add a \\\n\ngit push', 'git add a && git push'],
        ['git fetch && \\\n> git push', 'git fetch && git push'],
        ['$ git add . \\\n> file.txt', 'git add . file.txt'],
        ['% git commit -m "One\n> two"', 'git commit -m "One\ntwo"'],
        ['git add . \\\n> file.txt', 'git add . > file.txt'],
        ['git add . # a \\\ngit push', 'git add . && git push'],
        ['git add a \\\n# note\ngit push', 'git add a && git push'],
        ['$ git fetch &&\n> npm publish', 'git fetch && npm publish'],
        ['% git fetch ||\n> npm publish', 'git fetch || npm publish'],
        ['$ git log |\n> head', 'git log | head'],
        ['git fetch &&\n> npm publish', 'git fetch && > npm publish'],
        ['$ git log\n> out.txt', 'git log && > out.txt'],
        ['git add . &&\ngit push', 'git add . && git push'],
        ['git log |\nhead', 'git log | head'],
        ['git add .\n&& git push', 'git add . && git push'],
        [
            'git commit -m "One\n\n# two\n$ git three"\ngit push',
            'git commit -m "One\n\n# two\n$ git three" && git push'
        ],
        ['git commit -m "One\ntwo', 'git commit -m "One\ntwo'],
        ['$ npm test', '$ npm test'],
        ['', '']
    ])('cleans %j', (text, expected) => {
        expect(cleanPastedText(text, { platform: 'linux' })).toBe(expected)
    })

    it('keeps a folder path that ends with a backslash on Windows', () => {
        expect(cleanPastedText('git add src\\', { platform: 'win32' })).toBe('git add src\\')
    })
})

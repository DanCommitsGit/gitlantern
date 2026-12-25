import { describe, expect, it } from 'vitest'
import { serverNameOf } from './git-questions'

describe('serverNameOf', () => {
    it('leaves out https and the path', () => {
        expect(serverNameOf('https://github.com')).toBe('github.com')
        expect(serverNameOf('https://example.com:8443/team/repo.git')).toBe('example.com:8443')
    })

    it('keeps any other scheme', () => {
        expect(serverNameOf('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000')
    })
})

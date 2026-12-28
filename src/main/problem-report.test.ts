import { describe, expect, it } from 'vitest'
import { problemReportUrl } from './problem-report'

describe('problemReportUrl', () => {
    it('fills in the versions and the system', () => {
        const url = new URL(
            problemReportUrl({ version: '1.2.0', gitVersion: '2.56.1', system: 'Windows 10' })
        )

        expect(url.pathname).toBe('/DanCommitsGit/gitlantern/issues/new')
        expect(url.searchParams.get('body')).toContain('Version 1.2.0\ngit 2.56.1\nWindows 10')
    })
})

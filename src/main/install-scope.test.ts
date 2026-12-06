import { describe, expect, it } from 'vitest'
import { readInstallLocation } from './install-scope'

describe('readInstallLocation', () => {
    it('reads the folder from reg query output', () => {
        const output = [
            '',
            'HKEY_LOCAL_MACHINE\\Software\\ce20f5db-be4c-5c96-b775-7b74e1cfa12b',
            '    InstallLocation    REG_SZ    C:\\Program Files\\GitLantern',
            ''
        ].join('\r\n')

        expect(readInstallLocation(output)).toBe('C:\\Program Files\\GitLantern')
    })

    it('returns null when the output has no install folder', () => {
        expect(
            readInstallLocation('ERROR: The system was unable to find the specified registry key or value.')
        ).toBeNull()
    })
})

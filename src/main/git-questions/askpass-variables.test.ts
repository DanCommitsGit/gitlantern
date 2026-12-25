import { describe, expect, it } from 'vitest'
import { askpassVariables } from './askpass-variables'

const OURS = { GIT_ASKPASS: 'ours', SSH_ASKPASS: 'ours', SSH_ASKPASS_REQUIRE: 'force' }
const DESKTOP = { GIT_ASKPASS: 'theirs', SSH_ASKPASS: 'theirs' }

describe('askpassVariables', () => {
    it.each(['win32', 'darwin'] as const)('replaces programs already set on %s', (platform) => {
        expect(askpassVariables(platform, DESKTOP, 'ours', false)).toEqual(OURS)
    })

    it('uses the script on Linux when nothing is set, or only empty values', () => {
        expect(askpassVariables('linux', {}, 'ours', false)).toEqual(OURS)
        expect(askpassVariables('linux', { GIT_ASKPASS: '', SSH_ASKPASS: '' }, 'ours', false)).toEqual(OURS)
    })

    it("keeps Linux's SSH_ASKPASS, which git also falls back to", () => {
        expect(askpassVariables('linux', { SSH_ASKPASS: 'theirs' }, 'ours', false)).toEqual({
            SSH_ASKPASS_REQUIRE: 'force'
        })
    })

    it("keeps Linux's GIT_ASKPASS and still answers ssh", () => {
        expect(askpassVariables('linux', { GIT_ASKPASS: 'theirs' }, 'ours', false)).toEqual({
            SSH_ASKPASS: 'ours',
            SSH_ASKPASS_REQUIRE: 'force'
        })
    })

    it.each(['win32', 'linux', 'darwin'] as const)('leaves core.askPass in use on %s', (platform) => {
        expect(askpassVariables(platform, {}, 'ours', true)).toEqual({
            SSH_ASKPASS: 'ours',
            SSH_ASKPASS_REQUIRE: 'force'
        })
    })
})

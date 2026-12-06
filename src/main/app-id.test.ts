import { readFileSync } from 'node:fs'
import { UUID } from 'builder-util-runtime'
import { describe, expect, it } from 'vitest'
import { APP_ID, INSTALLER_GUID } from './app-id'

describe('APP_ID', () => {
    it('matches appId in electron-builder.yml', () => {
        const builderConfig = readFileSync('electron-builder.yml', 'utf8')
        expect(builderConfig).toMatch(/^appId: (.+)$/m)
        expect(builderConfig.match(/^appId: (.+)$/m)![1].trim()).toBe(APP_ID)
    })
})

describe('INSTALLER_GUID', () => {
    it('matches the ID electron-builder derives from APP_ID', () => {
        // ELECTRON_BUILDER_NS_UUID in electron-builder's NsisTarget.
        const electronBuilderNamespace = UUID.parse('50e065bc-3134-11e6-9bab-38c9862bdaf3')
        expect(UUID.v5(APP_ID, electronBuilderNamespace)).toBe(INSTALLER_GUID)
    })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APP_ID } from './app-id'

describe('APP_ID', () => {
    it('matches appId in electron-builder.yml', () => {
        const builderConfig = readFileSync('electron-builder.yml', 'utf8')
        expect(builderConfig).toMatch(/^appId: (.+)$/m)
        expect(builderConfig.match(/^appId: (.+)$/m)![1].trim()).toBe(APP_ID)
    })
})

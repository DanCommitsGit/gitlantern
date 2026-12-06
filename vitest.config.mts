import { defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        // Tests that run real git take several times longer when the whole suite runs, so they can exceed the 5 s default.
        testTimeout: 15_000
    }
})

import { defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        // The slowest tests start about 100 git processes or more, and can take over 15 s on a busy computer.
        testTimeout: 60_000
    }
})

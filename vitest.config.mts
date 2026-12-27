import { defineConfig } from 'vitest/config'

export default defineConfig({
    test: {
        include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
        setupFiles: ['./src/main/git/test-process-job.mts', './src/main/git/test-editor.mts'],
        // The slowest tests start about 100 git processes or more, and can take over 15 s on a busy computer.
        testTimeout: 60_000,
        // Some hooks build a repository and start a rebase in it, which can take over 10 s on a busy computer.
        hookTimeout: 60_000
    }
})

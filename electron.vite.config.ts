import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { bundledNotices, installedNotices, styleNotices } from './scripts/open-source-notices'

export default defineConfig({
    main: {
        plugins: [bundledNotices('main'), installedNotices()]
    },
    preload: {
        plugins: [bundledNotices('preload')]
    },
    renderer: {
        plugins: [react(), tailwindcss(), bundledNotices('renderer'), styleNotices()],
        worker: {
            format: 'es',
            plugins: () => [bundledNotices('renderer-worker')]
        }
    }
})

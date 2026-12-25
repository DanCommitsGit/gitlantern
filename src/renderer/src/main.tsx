import '@fontsource-variable/ibm-plex-sans'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@fontsource/ibm-plex-mono/600.css'
import './styles/index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { GitQuestionDialog } from './components/GitQuestionDialog'
import { trackKeyboardFocus } from './keyboard-focus'
import { PushPopup } from './push-popup/PushPopup'
import { reportErrors } from './report-errors'
import { SettingsProvider } from './settings/SettingsProvider'
import { listenForMenuCommands } from './use-menu-command'

reportErrors()
trackKeyboardFocus()
document.documentElement.dataset['platform'] = window.api.platform

const root = createRoot(document.getElementById('root')!)
if (window.location.hash === '#push-popup') {
    root.render(
        <StrictMode>
            <PushPopup />
        </StrictMode>
    )
} else {
    listenForMenuCommands()
    root.render(
        <StrictMode>
            <ErrorBoundary>
                <SettingsProvider>
                    <App />
                    <GitQuestionDialog />
                </SettingsProvider>
            </ErrorBoundary>
        </StrictMode>
    )
}

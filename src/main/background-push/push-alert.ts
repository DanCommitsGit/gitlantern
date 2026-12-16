import type { PushFailureAlert, PushSuccessAlert, Settings } from '../../shared/settings'

/** How to tell the user that a push ended while the window was closed. */
export function pushAlertFor(
    failed: boolean,
    settings: Pick<Settings, 'pushSuccessAlert' | 'pushFailureAlert'>,
    platform: string
): PushSuccessAlert | PushFailureAlert {
    // Notifications may not appear from a macOS build with no Developer ID signature.
    if (platform === 'darwin') return 'popup'
    return failed ? settings.pushFailureAlert : settings.pushSuccessAlert
}

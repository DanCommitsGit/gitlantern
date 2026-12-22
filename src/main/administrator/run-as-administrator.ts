import type { RunAsAdministrator } from './administrator'
import { runAsLinuxAdministrator } from './linux'
import { runAsMacosAdministrator } from './macos'
import { runAsWindowsAdministrator } from './windows'

/** Asks for an administrator's approval with the system's own prompt. */
export const runAsAdministrator: RunAsAdministrator =
    process.platform === 'win32'
        ? runAsWindowsAdministrator
        : process.platform === 'darwin'
          ? runAsMacosAdministrator
          : runAsLinuxAdministrator

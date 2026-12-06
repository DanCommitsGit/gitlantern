// Must equal appId in electron-builder.yml. Windows matches notifications and taskbar entries to the
// installed app by this ID, and the installer derives its upgrade ID from appId, so changing the ID
// breaks upgrades of installed copies.
export const APP_ID = 'io.github.dancommitsgit.gitlantern'

// The Windows installer's ID, which electron-builder derives from APP_ID. The installer's registry keys are named
// after it.
export const INSTALLER_GUID = 'ce20f5db-be4c-5c96-b775-7b74e1cfa12b'

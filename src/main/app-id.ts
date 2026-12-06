// Must equal appId in electron-builder.yml. Windows matches notifications and taskbar entries to the
// installed app by this ID, and the installer derives its upgrade ID from appId, so changing the ID
// breaks upgrades of installed copies.
export const APP_ID = 'io.github.dancommitsgit.gitlantern'

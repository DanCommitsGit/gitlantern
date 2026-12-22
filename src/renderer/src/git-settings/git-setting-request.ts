// Asks the title bar to open Git settings at the setting with this key. Each request is a new object, so repeating one
// opens the dialog again.
export interface GitSettingRequest {
    key: string
}

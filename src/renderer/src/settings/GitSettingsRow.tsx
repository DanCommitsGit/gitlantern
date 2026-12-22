/** The row in the Git section of Settings that opens the Git settings dialog. */
export function GitSettingsRow({ onOpen }: { onOpen(): void }): React.JSX.Element {
    return (
        <div className="setting-row">
            <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <p className="font-medium">Git settings</p>
                    <p className="mt-0.5 text-small text-ink-2">
                        Every setting git has, in the system, global, local and worktree config files.
                    </p>
                </div>
                <button className="button" type="button" onClick={onOpen}>
                    Open…
                </button>
            </div>
        </div>
    )
}

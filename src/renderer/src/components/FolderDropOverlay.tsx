interface FolderDropOverlayProps {
    opensInNewWindow: boolean
}

export function FolderDropOverlay({ opensInNewWindow }: FolderDropOverlayProps): React.JSX.Element {
    return (
        <div className="pointer-events-none fixed inset-0 bg-scrim p-3">
            <div className="flex h-full items-center justify-center rounded-xl border-2 border-dashed border-lamp">
                <p className="text-title text-ink">
                    {opensInNewWindow ? 'Drop to open in a new window' : 'Drop to open'}
                </p>
            </div>
        </div>
    )
}

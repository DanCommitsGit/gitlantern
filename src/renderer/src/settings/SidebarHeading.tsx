/** Names a group of sections in the sidebar of a settings dialog. */
export function SidebarHeading({ name }: { name: string }): React.JSX.Element {
    return <p className="px-2 pt-3 pb-1 text-label text-ink-3">{name}</p>
}

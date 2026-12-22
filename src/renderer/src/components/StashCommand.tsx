import { formatCommand, type GitAction } from '../../../shared/git-actions'

/** The command a stash runs, with the one you'd type beside it when they differ. */
export function StashCommand({ action }: { action: GitAction }): React.JSX.Element {
    const typedCommand = formatCommand(action.typedArguments)
    if (!action.differsFromTyped) return <div className="command-box wrap-anywhere">{typedCommand}</div>
    return (
        <div className="command-box grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-2 gap-y-0.5 wrap-anywhere">
            <span className="text-small text-ink-2">You&apos;d type</span>
            <span>{typedCommand}</span>
            <span className="text-small text-ink-2">Runs</span>
            <span>{formatCommand(action.gitArguments)}</span>
        </div>
    )
}

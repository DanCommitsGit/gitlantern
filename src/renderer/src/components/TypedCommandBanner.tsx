import { hasFailed } from '../typed-command/command-end'
import type { TypedCommandSession } from '../typed-command/use-typed-command'
import { oneLine } from '../typed-command/typed-line-text'
import { DismissButton } from './DismissButton'
import { ShowOutputButton } from './ShowOutputButton'

/** Shows a typed command that runs or failed while Search commands is closed. */
export function TypedCommandBanner({ session }: { session: TypedCommandSession }): React.JSX.Element | null {
    const { command, isBoxOpen } = session
    if (command === null || isBoxOpen) return null
    const hasCommandFailed = hasFailed(command)
    // A command that only reads is stopped when the box closes.
    if (!hasCommandFailed && !session.isChanging) return null

    return (
        <div
            className={`banner flex flex-none items-center gap-3 rounded-none ${hasCommandFailed ? 'banner-danger' : 'banner-warning'}`}
        >
            <span className="min-w-0 flex-1 truncate font-semibold">
                {hasCommandFailed ? `${oneLine(command.text)} failed` : `Running ${oneLine(command.text)}`}
            </span>
            <ShowOutputButton onClick={session.showOutput} />
            {hasCommandFailed ? (
                <DismissButton onClick={session.dismiss} />
            ) : (
                <button className="button flex-none" type="button" onClick={session.stop}>
                    Stop command
                </button>
            )}
        </div>
    )
}

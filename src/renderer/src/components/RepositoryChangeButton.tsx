import { useContext, type ButtonHTMLAttributes } from 'react'
import { RepositoryLockContext } from '../repository-lock'
import { TextTooltip } from './TextTooltip'

/** A button that opens a way to change the repository, greyed out with the reason while nothing may change it. */
export function RepositoryChangeButton({
    onClick,
    children,
    ...buttonProps
}: ButtonHTMLAttributes<HTMLButtonElement>): React.JSX.Element {
    const lockReason = useContext(RepositoryLockContext)
    const button = (
        <button
            type="button"
            {...buttonProps}
            aria-disabled={lockReason !== null || undefined}
            onClick={(event) => {
                if (lockReason === null) onClick?.(event)
            }}
        >
            {children}
        </button>
    )
    return lockReason === null ? button : <TextTooltip text={lockReason}>{button}</TextTooltip>
}

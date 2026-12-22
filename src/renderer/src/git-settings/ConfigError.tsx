/** Why a change to a setting couldn't be made. */
export function ConfigError({ message }: { message: string | null }): React.JSX.Element | null {
    if (message === null) return null
    return (
        <p className="text-small text-danger" role="alert">
            {message}
        </p>
    )
}

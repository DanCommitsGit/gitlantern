import { LoaderCircle } from 'lucide-react'

/** What a button shows while the command it started is running. */
export function RunningLabel({ label }: { label: string }): React.JSX.Element {
    return (
        <>
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            <span className="centered-label">{label}</span>
        </>
    )
}

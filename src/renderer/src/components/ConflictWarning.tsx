import { TriangleAlert } from 'lucide-react'

/** The files git is expected to stop on. */
export function ConflictWarning({ heading, paths }: { heading: string; paths: string[] }): React.JSX.Element {
    return (
        <div className="banner banner-warning flex flex-none items-start gap-2">
            <TriangleAlert className="size-4 flex-none" />
            <div className="min-w-0">
                {heading}
                <ul className="mt-1 font-mono wrap-anywhere">
                    {paths.map((path) => (
                        <li key={path}>{path}</li>
                    ))}
                </ul>
            </div>
        </div>
    )
}

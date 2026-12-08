import type { ReactNode } from 'react'
import type { CommitDetailPlace } from '../../../shared/settings'
import { ResizableSplit } from './ResizableSplit'

interface DetailPanesProps {
    place: CommitDetailPlace
    summary: ReactNode
    // The file list, given the class that sizes it for `place`.
    files(className: string): ReactNode
    diff: ReactNode
}

/** The summary and file list of a selected row in History, with the diff of one file. */
export function DetailPanes({ place, summary, files, diff }: DetailPanesProps): React.JSX.Element {
    return place === 'under' ? (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize file list"
            className="min-h-0 min-w-0 flex-1"
            first={
                <section className="pane flex-1">
                    {summary}
                    {files('list-scroll')}
                </section>
            }
            second={diff}
        />
    ) : (
        <section className="pane min-w-0 flex-1">
            {summary}
            {files('max-h-36 flex-none overflow-auto border-b border-line')}
            {diff}
        </section>
    )
}

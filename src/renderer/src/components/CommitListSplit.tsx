import { ResizableSplit } from './ResizableSplit'

interface CommitListSplitProps {
    // Where the detail of the selected commit goes, from the settings.
    place: 'under' | 'right'
    separatorLabel: string
    list: React.ReactNode
    detail: React.ReactNode
}

/** A list of commits with the detail of the selected commit under it or to its right. */
export function CommitListSplit({
    place,
    separatorLabel,
    list,
    detail
}: CommitListSplitProps): React.JSX.Element {
    if (place === 'under') {
        return (
            <section className="pane flex-1">
                <ResizableSplit
                    sizeSetting="logHeightPercent"
                    separatorLabel={separatorLabel}
                    className="min-h-0 flex-1"
                    first={<div className="flex min-h-0 min-w-0 flex-1 flex-col">{list}</div>}
                    second={detail}
                />
            </section>
        )
    }
    return (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel={separatorLabel}
            className="min-w-0 flex-1"
            first={<section className="pane flex-1">{list}</section>}
            second={detail || <section className="pane flex-1" />}
        />
    )
}

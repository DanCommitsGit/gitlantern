import { useId } from 'react'
import { GRAPH_LINE_SHAPES } from '../../../shared/settings'
import { layoutCommitGraph } from '../commit-graph'
import { CommitGraph } from '../components/CommitGraph'
import { ROW_HEIGHT } from '../components/CommitRow'
import { laneWidthOf } from '../graph-drawing'
import { HighlightedText } from '../search/SearchHighlight'
import { GRAPH_PREVIEW_COMMITS } from './graph-preview-commits'
import { SETTING_TEXT } from './setting-text'
import { useSettings } from './settings-context'

const previewGraph = layoutCommitGraph(GRAPH_PREVIEW_COMMITS)
const previewDots = GRAPH_PREVIEW_COMMITS.map((commit) => ({
    isMerge: commit.parentHashes.length > 1,
    isHead: commit.isHead
}))

export function GraphLinesSetting(): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const labelId = useId()
    const { label, choices } = SETTING_TEXT.graphLineShape
    const position = GRAPH_LINE_SHAPES.indexOf(settings.graphLineShape)
    const shapeName = choices[position].label

    return (
        <div className="panel flex gap-4 px-3.5 py-3">
            <div className="min-w-0 flex-1">
                <p className="font-medium" id={labelId}>
                    <HighlightedText text={label} />
                </p>
                <input
                    className="mt-2.5 w-full"
                    type="range"
                    min={0}
                    max={GRAPH_LINE_SHAPES.length - 1}
                    step={1}
                    value={position}
                    aria-labelledby={labelId}
                    aria-valuetext={shapeName}
                    onChange={(event) =>
                        saveSetting('graphLineShape', GRAPH_LINE_SHAPES[Number(event.target.value)])
                    }
                />
                <div className="flex justify-between text-small text-ink-2" aria-hidden="true">
                    <span>Corners</span>
                    <span>Curves</span>
                </div>
                <p className="mt-2">
                    <HighlightedText text={shapeName} />
                </p>
            </div>
            <CommitGraph
                className="flex-none rounded-sm bg-sunken"
                graph={previewGraph}
                dots={previewDots}
                laneWidth={laneWidthOf(settings.graphSpacing)}
                rowHeight={ROW_HEIGHT}
                lineShape={settings.graphLineShape}
            />
        </div>
    )
}

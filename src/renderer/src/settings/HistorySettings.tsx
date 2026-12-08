import { ChoiceSetting } from './ChoiceSetting'
import { GraphLinesSetting } from './GraphLinesSetting'

export function HistorySettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="logStyle" />
            <GraphLinesSetting />
            <ChoiceSetting settingKey="graphSpacing" />
            <ChoiceSetting settingKey="commitDetailPlace" />
            <ChoiceSetting settingKey="comparedCommitsStyle" />
        </div>
    )
}

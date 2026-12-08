import { ChoiceSetting } from './ChoiceSetting'

export function ChangesSettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="fileListStyle" />
            <ChoiceSetting settingKey="summaryLimit" />
            <ChoiceSetting settingKey="conflictLayout" />
        </div>
    )
}

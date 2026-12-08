import { CheckSetting } from './CheckSetting'

export function HintsAndCommandsSettings(): React.JSX.Element {
    return (
        <div className="panel flex flex-col gap-3 px-3.5 py-3">
            <CheckSetting settingKey="commandCard" />
            <CheckSetting settingKey="commandBar" />
        </div>
    )
}

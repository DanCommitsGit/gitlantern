import { CheckSetting } from './CheckSetting'
import { ChoiceSetting } from './ChoiceSetting'

export function BranchesSettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="branchListStyle" />
            <ChoiceSetting settingKey="branchOrder" />
            <div className="panel px-3.5 py-3">
                <CheckSetting settingKey="fastForwardMerges" />
            </div>
            <ChoiceSetting settingKey="squashMessage" />
        </div>
    )
}

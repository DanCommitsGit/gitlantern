import { ChoiceSetting } from './ChoiceSetting'

export function BranchesSettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="branchListStyle" />
            <ChoiceSetting settingKey="branchOrder" />
        </div>
    )
}

import { ChoiceSetting } from './ChoiceSetting'
import { RemoteUrlRules } from './RemoteUrlRules'

export function RemotesSettings(): React.JSX.Element {
    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="remoteUrlStyle" />
            <RemoteUrlRules />
        </div>
    )
}

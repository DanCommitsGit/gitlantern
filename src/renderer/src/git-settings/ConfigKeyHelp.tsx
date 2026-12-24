import { Tooltip } from '@base-ui/react/tooltip'
import { useState, type ReactElement } from 'react'
import { ConfigDescription } from './ConfigDescription'
import { GIT_CONFIG_DOCUMENTATION_URL } from './config-text'
import { useConfigDescription } from './use-config-description'
import { TooltipPositioner } from '../components/popup-positioners'

interface ConfigKeyHelpProps {
    /** The key whose description is shown, such as `remote.<name>.url`. */
    keyName: string
    /** The key as shown. It must take keyboard focus, so the description shows for keyboard users. */
    children: ReactElement
}

/** Shows a key's description from git's documentation while the user hovers over the key or the key has keyboard focus. */
export function ConfigKeyHelp({ keyName, children }: ConfigKeyHelpProps): React.JSX.Element {
    const [isWanted, setIsWanted] = useState(false)
    const description = useConfigDescription(keyName, isWanted)
    return (
        <Tooltip.Root onOpenChange={(open) => open && setIsWanted(true)}>
            <Tooltip.Trigger render={children} />
            <Tooltip.Portal>
                <TooltipPositioner side="bottom" align="start" sideOffset={6}>
                    <Tooltip.Popup className="popover-card max-h-[min(360px,60vh)] w-120 max-w-[calc(100vw-48px)] overflow-auto">
                        {typeof description === 'string' && <ConfigDescription text={description} />}
                        <a
                            className="w-fit text-ink underline underline-offset-2"
                            href={GIT_CONFIG_DOCUMENTATION_URL}
                            target="_blank"
                            rel="noreferrer"
                        >
                            git&apos;s documentation
                        </a>
                    </Tooltip.Popup>
                </TooltipPositioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    )
}

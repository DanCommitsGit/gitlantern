import { Terminal } from 'lucide-react'
import { TextTooltip } from '../components/TextTooltip'
import { COMMAND_LINE_ONLY_EXPLANATION } from './config-text'

/** Marks a key that GitLantern doesn't use, so changing it only affects git on the command line. */
export function CommandLineOnlyLabel(): React.JSX.Element {
    return (
        <TextTooltip text={COMMAND_LINE_ONLY_EXPLANATION}>
            <span className="flex w-fit items-center gap-1 text-small text-ink-2" tabIndex={0}>
                <Terminal className="size-3.5 flex-none" aria-hidden="true" />
                Command line only
            </span>
        </TextTooltip>
    )
}

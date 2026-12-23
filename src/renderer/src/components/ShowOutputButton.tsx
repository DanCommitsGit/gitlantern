import { TextTooltip } from './TextTooltip'

export function ShowOutputButton({ onClick }: { onClick(): void }): React.JSX.Element {
    return (
        <TextTooltip text="Shows what the command printed">
            <button className="button flex-none" type="button" onClick={onClick}>
                Show output
            </button>
        </TextTooltip>
    )
}

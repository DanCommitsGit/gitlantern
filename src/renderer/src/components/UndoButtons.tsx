import { Redo, Undo as UndoIcon, type LucideIcon } from 'lucide-react'
import type { UndoDirection, UndoStep } from '../../../shared/undo'
import type { CommandPreview } from '../command-preview'
import type { Undo } from '../use-undo'
import { CommandButton } from './CommandButton'

const DIRECTIONS: { direction: UndoDirection; name: string; Icon: LucideIcon }[] = [
    { direction: 'undo', name: 'Undo', Icon: UndoIcon },
    { direction: 'redo', name: 'Redo', Icon: Redo }
]

function previewOf(name: string, step: UndoStep | null, offReason: string | null): CommandPreview {
    if (step === null) {
        return { typedCommand: '', explanation: offReason ?? `Nothing to ${name.toLowerCase()}` }
    }
    return { typedCommand: step.commands.join(' && '), explanation: `${name} ${step.label}` }
}

export function UndoButtons({ undo }: { undo: Undo }): React.JSX.Element {
    return (
        <div className="flex gap-1">
            {DIRECTIONS.map(({ direction, name, Icon }) => {
                const step = undo.offReason === null ? undo.state[direction] : null
                const label =
                    undo.offReason ??
                    (step === null ? `Nothing to ${name.toLowerCase()}` : `${name} ${step.label}`)
                return (
                    <CommandButton
                        key={direction}
                        className="button button-quiet button-icon"
                        aria-label={label}
                        title={step === null ? label : undefined}
                        disabled={step === null || undo.isRunning}
                        preview={previewOf(name, step, undo.offReason)}
                        menuCommand={direction}
                        label={label}
                        onClick={() => undo.run(direction)}
                    >
                        <Icon className="size-4 flex-none" />
                    </CommandButton>
                )
            })}
        </div>
    )
}

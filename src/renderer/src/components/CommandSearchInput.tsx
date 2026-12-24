import { Autocomplete } from '@base-ui/react/autocomplete'
import { ArrowLeft } from 'lucide-react'
import type { ComponentProps } from 'react'

type InputProps = ComponentProps<typeof Autocomplete.Input>

interface CommandSearchInputProps extends InputProps {
    // What to pick in the open list of choices; undefined while the commands are listed.
    choicePlaceholder: string | undefined
    // Present while a list of choices is open.
    onBack: (() => void) | undefined
}

/** The top of the Search commands box. */
export function CommandSearchInput({
    choicePlaceholder,
    onBack,
    ...inputProps
}: CommandSearchInputProps): React.JSX.Element {
    const text = choicePlaceholder ?? 'Search commands'
    return (
        <div className="flex items-center gap-1">
            {onBack && (
                <button
                    className="button button-quiet button-icon flex-none"
                    type="button"
                    aria-label="Back to commands"
                    onClick={onBack}
                >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                </button>
            )}
            <Autocomplete.Input
                {...inputProps}
                className="input min-w-0 flex-1"
                aria-label={text}
                placeholder={text}
            />
        </div>
    )
}

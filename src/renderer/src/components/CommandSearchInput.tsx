import { Autocomplete } from '@base-ui/react/autocomplete'
import { ArrowLeft } from 'lucide-react'
import type { ComponentProps, Ref } from 'react'

type InputProps = Omit<ComponentProps<typeof Autocomplete.Input>, 'ref'>

interface CommandSearchInputProps extends InputProps {
    ref: Ref<HTMLTextAreaElement>
    // What to pick in the open list of choices; undefined while the commands are listed.
    choicePlaceholder: string | undefined
    // Present while a list of choices is open.
    onBack: (() => void) | undefined
    // While a git command is typed.
    isMonospace: boolean
    lineCount: number
}

// The lines shown before the input scrolls.
const MAXIMUM_LINES = 6

/** The top of the Search commands box. */
export function CommandSearchInput({
    choicePlaceholder,
    onBack,
    isMonospace,
    lineCount,
    ref,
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
                // A textarea, so a pasted line break inside quotes is kept. A long line scrolls sideways.
                render={<textarea ref={ref} rows={Math.min(lineCount, MAXIMUM_LINES)} />}
                // Base UI sets these only on an input element.
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                className={`input min-w-0 flex-1 resize-none overflow-x-hidden overflow-y-auto leading-5 whitespace-pre ${isMonospace ? 'font-mono' : ''}`}
                aria-label={text}
                placeholder={text}
            />
        </div>
    )
}

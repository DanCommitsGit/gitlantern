import { Autocomplete } from '@base-ui/react/autocomplete'
import { splitPerson } from '../../../shared/person'

interface PersonInputProps {
    id: string
    value: string
    placeholder?: string
    people: string[]
    onChange(value: string): void
}

// A text field that suggests people as you type, matching their name or email.
export function PersonInput({
    id,
    value,
    placeholder,
    people,
    onChange
}: PersonInputProps): React.JSX.Element {
    return (
        <Autocomplete.Root items={people} value={value} onValueChange={onChange}>
            <Autocomplete.Input className="input" id={id} placeholder={placeholder} />
            <Autocomplete.Portal>
                <Autocomplete.Positioner sideOffset={4} align="start">
                    <Autocomplete.Popup className="popover-card max-h-72 w-(--anchor-width) gap-0 overflow-auto p-1 empty:hidden">
                        <Autocomplete.List>
                            {(person: string) => {
                                const { name, email } = splitPerson(person)
                                return (
                                    <Autocomplete.Item
                                        key={person}
                                        value={person}
                                        className="flex cursor-pointer flex-col rounded-md px-2 py-1 data-highlighted:bg-hover"
                                    >
                                        <span>{name}</span>
                                        {email !== '' && (
                                            <span className="text-small text-ink-3">{email}</span>
                                        )}
                                    </Autocomplete.Item>
                                )
                            }}
                        </Autocomplete.List>
                    </Autocomplete.Popup>
                </Autocomplete.Positioner>
            </Autocomplete.Portal>
        </Autocomplete.Root>
    )
}

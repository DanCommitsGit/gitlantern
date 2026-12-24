import { Autocomplete } from '@base-ui/react/autocomplete'
import { splitPerson } from '../../../shared/person'
import { HighlightedText, SearchHighlight } from '../search/SearchHighlight'
import { fuzzyFilter } from '../../../shared/text-search'
import { useSearchFocus } from '../search/use-search-focus'
import { ComboboxPositioner } from './popup-positioners'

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
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    return (
        <Autocomplete.Root
            items={people}
            filteredItems={fuzzyFilter(people, value)}
            value={value}
            onValueChange={onChange}
        >
            <Autocomplete.Input className="input" id={id} placeholder={placeholder} {...focusHandlers} />
            <Autocomplete.Portal>
                <ComboboxPositioner sideOffset={4} align="start">
                    <Autocomplete.Popup className="popover-card max-h-72 w-(--anchor-width) min-w-60 gap-0 overflow-auto p-1 empty:hidden">
                        <SearchHighlight query={value} mode="fuzzy" isSearchFocused={isSearchFocused}>
                            <Autocomplete.List>
                                {(person: string) => {
                                    const { name, email } = splitPerson(person)
                                    return (
                                        <Autocomplete.Item key={person} value={person} className="menu-item">
                                            <span className="flex min-w-0 flex-col">
                                                <span>
                                                    <HighlightedText text={name} />
                                                </span>
                                                {email !== '' && (
                                                    <span className="text-small text-ink-3">
                                                        <HighlightedText text={email} />
                                                    </span>
                                                )}
                                            </span>
                                        </Autocomplete.Item>
                                    )
                                }}
                            </Autocomplete.List>
                        </SearchHighlight>
                    </Autocomplete.Popup>
                </ComboboxPositioner>
            </Autocomplete.Portal>
        </Autocomplete.Root>
    )
}

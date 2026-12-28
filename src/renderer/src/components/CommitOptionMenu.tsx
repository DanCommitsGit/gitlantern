import { Combobox } from '@base-ui/react/combobox'
import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import {
    COMMIT_OPTION_DEFINITIONS,
    commitOptionFlag,
    REFUSED_COMMIT_FLAGS,
    type CommitOptionDefinition
} from '../../../shared/commit-options'
import { HighlightedText, SearchHighlight } from '../search/SearchHighlight'
import { fuzzyFilter } from '../../../shared/text-search'
import { useSearchFocus } from '../search/use-search-focus'
import { ComboboxPositioner } from './popup-positioners'

interface OptionGroup {
    value: string
    items: CommitOptionDefinition[]
}

interface CommitOptionMenuProps {
    // Names of the options already added, which the menu leaves out unless they can repeat.
    addedNames: string[]
    onAdd(definition: CommitOptionDefinition): void
}

export function CommitOptionMenu({ addedNames, onAdd }: CommitOptionMenuProps): React.JSX.Element {
    const [search, setSearch] = useState('')
    // Set when the picked option has a value field. The popup then skips returning focus to the Option button.
    const pickedValueOption = useRef(false)
    const available = COMMIT_OPTION_DEFINITIONS.filter(
        (definition) => definition.repeatable || !addedNames.includes(definition.name)
    )
    const toGroups = (definitions: CommitOptionDefinition[]): OptionGroup[] =>
        [
            { value: 'Common', items: definitions.filter((definition) => definition.common) },
            { value: 'More', items: definitions.filter((definition) => !definition.common) }
        ].filter((group) => group.items.length > 0)
    const matching = fuzzyFilter(available, search, ['label', 'name', 'aliases'])
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    const refusedReason = REFUSED_COMMIT_FLAGS[search.trim()]

    return (
        <Combobox.Root
            items={toGroups(available)}
            filteredItems={toGroups(matching)}
            value={null}
            inputValue={search}
            onInputValueChange={setSearch}
            onOpenChange={(open) => {
                if (!open) setSearch('')
            }}
            itemToStringLabel={(definition: CommitOptionDefinition) => definition.label}
            autoHighlight
            onValueChange={(definition: CommitOptionDefinition | null) => {
                if (definition === null) return
                pickedValueOption.current = definition.takesValue === true
                onAdd(definition)
            }}
        >
            <Combobox.Trigger className="button button-quiet px-1.5">
                <Plus className="size-4" />
                <span className="centered-label">Option</span>
            </Combobox.Trigger>
            <Combobox.Portal>
                <ComboboxPositioner sideOffset={6} align="end">
                    <Combobox.Popup
                        className="popover-card max-h-96 gap-1 p-1"
                        finalFocus={() => {
                            const returnToButton = !pickedValueOption.current
                            pickedValueOption.current = false
                            return returnToButton
                        }}
                    >
                        <Combobox.Input
                            className="input font-mono"
                            aria-label="Find an option"
                            {...focusHandlers}
                        />
                        {refusedReason !== undefined && (
                            <div className="flex flex-col gap-0.5 px-2 py-1.5">
                                <code className="text-small text-ink-3">{search.trim()}</code>
                                <span className="text-small text-danger">{refusedReason}</span>
                            </div>
                        )}
                        {refusedReason === undefined && (
                            <Combobox.Empty>
                                <div className="px-2 py-1.5 text-small text-ink-3">No matching option</div>
                            </Combobox.Empty>
                        )}
                        <SearchHighlight query={search} mode="fuzzy" isSearchFocused={isSearchFocused}>
                            <Combobox.List className="overflow-auto">
                                {(group: OptionGroup) => (
                                    <Combobox.Group key={group.value} items={group.items}>
                                        <Combobox.GroupLabel className="menu-group-label">
                                            {group.value}
                                        </Combobox.GroupLabel>
                                        <Combobox.Collection>
                                            {(definition: CommitOptionDefinition) => (
                                                <Combobox.Item
                                                    key={definition.name}
                                                    value={definition}
                                                    className="menu-item"
                                                >
                                                    <span className="centered-label grow">
                                                        <HighlightedText text={definition.label} />
                                                    </span>
                                                    <code className="centered-label text-small text-ink-3">
                                                        <HighlightedText
                                                            text={commitOptionFlag(definition)}
                                                        />
                                                    </code>
                                                </Combobox.Item>
                                            )}
                                        </Combobox.Collection>
                                    </Combobox.Group>
                                )}
                            </Combobox.List>
                        </SearchHighlight>
                    </Combobox.Popup>
                </ComboboxPositioner>
            </Combobox.Portal>
        </Combobox.Root>
    )
}

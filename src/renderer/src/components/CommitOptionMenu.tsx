import { Combobox } from '@base-ui/react/combobox'
import { Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import {
    COMMIT_OPTION_DEFINITIONS,
    REFUSED_COMMIT_FLAGS,
    type CommitOptionDefinition
} from '../../../shared/commit-options'

interface OptionGroup {
    value: string
    items: CommitOptionDefinition[]
}

function matchesSearch(definition: CommitOptionDefinition, query: string): boolean {
    const search = query.trim().toLowerCase()
    return [definition.label, definition.name, ...(definition.aliases ?? [])].some((text) =>
        text.toLowerCase().includes(search)
    )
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
    const groups: OptionGroup[] = [
        { value: 'Common', items: available.filter((definition) => definition.common) },
        { value: 'More', items: available.filter((definition) => !definition.common) }
    ].filter((group) => group.items.length > 0)
    const refusedReason = REFUSED_COMMIT_FLAGS[search.trim()]

    return (
        <Combobox.Root
            items={groups}
            value={null}
            inputValue={search}
            onInputValueChange={setSearch}
            onOpenChange={(open) => {
                if (!open) setSearch('')
            }}
            itemToStringLabel={(definition: CommitOptionDefinition) => definition.label}
            filter={matchesSearch}
            autoHighlight
            onValueChange={(definition: CommitOptionDefinition | null) => {
                if (definition === null) return
                pickedValueOption.current = definition.takesValue === true
                onAdd(definition)
            }}
        >
            <Combobox.Trigger className="button button-quiet px-1.5">
                <Plus className="size-4" />
                Option
            </Combobox.Trigger>
            <Combobox.Portal>
                <Combobox.Positioner sideOffset={6} align="end">
                    <Combobox.Popup
                        className="popover-card max-h-96 gap-1 p-1"
                        finalFocus={() => {
                            const returnToButton = !pickedValueOption.current
                            pickedValueOption.current = false
                            return returnToButton
                        }}
                    >
                        <Combobox.Input className="input font-mono" aria-label="Find an option" />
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
                        <Combobox.List className="overflow-auto">
                            {(group: OptionGroup) => (
                                <Combobox.Group key={group.value} items={group.items}>
                                    <Combobox.GroupLabel className="px-2 pt-2 pb-0.5 text-small text-ink-3">
                                        {group.value}
                                    </Combobox.GroupLabel>
                                    <Combobox.Collection>
                                        {(definition: CommitOptionDefinition) => (
                                            <Combobox.Item
                                                key={definition.name}
                                                value={definition}
                                                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 data-highlighted:bg-hover"
                                            >
                                                <span className="grow">{definition.label}</span>
                                                <code className="text-small text-ink-3">
                                                    {definition.name}
                                                </code>
                                            </Combobox.Item>
                                        )}
                                    </Combobox.Collection>
                                </Combobox.Group>
                            )}
                        </Combobox.List>
                    </Combobox.Popup>
                </Combobox.Positioner>
            </Combobox.Portal>
        </Combobox.Root>
    )
}

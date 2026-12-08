import { useRef, type ReactNode } from 'react'
import { Group, Panel, Separator, type Layout, type LayoutChangedMeta } from 'react-resizable-panels'
import { PANEL_WIDTH_LIMITS } from '../../../shared/settings'
import { useSettings } from '../settings/settings-context'

const DIFF_MIN_WIDTH = 360
const LOG_SPLIT_MIN_HEIGHT = 150

type SplitSetting = 'sidebarWidth' | 'listWidth' | 'logHeightPercent'

// react-resizable-panels reads numbers as pixels, so these limits are pixels even for the percentage split.
const SPLITS = {
    sidebarWidth: {
        orientation: 'horizontal',
        firstMin: PANEL_WIDTH_LIMITS.sidebarWidth.min,
        firstMax: PANEL_WIDTH_LIMITS.sidebarWidth.max,
        secondMin: undefined
    },
    listWidth: {
        orientation: 'horizontal',
        firstMin: PANEL_WIDTH_LIMITS.listWidth.min,
        firstMax: PANEL_WIDTH_LIMITS.listWidth.max,
        secondMin: DIFF_MIN_WIDTH
    },
    logHeightPercent: {
        orientation: 'vertical',
        firstMin: LOG_SPLIT_MIN_HEIGHT,
        firstMax: undefined,
        secondMin: LOG_SPLIT_MIN_HEIGHT
    }
} as const

const FIRST_PANEL_ID = 'first'

interface ResizableSplitProps {
    /** The setting that holds the first panel's saved size, which also picks the orientation and limits. */
    sizeSetting: SplitSetting
    /** Names the separator for screen readers, such as "Resize sidebar". */
    separatorLabel: string
    className?: string
    first: ReactNode
    second: ReactNode
}

/** Two panels with a draggable line between them. The first panel's size is saved when the user drags the line. */
export function ResizableSplit({
    sizeSetting,
    separatorLabel,
    className,
    first,
    second
}: ResizableSplitProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const groupRef = useRef<HTMLDivElement>(null)
    const separatorRef = useRef<HTMLDivElement>(null)
    const split = SPLITS[sizeSetting]
    const isVertical = split.orientation === 'vertical'
    const savedSize = settings[sizeSetting]

    function saveSize(layout: Layout, meta: LayoutChangedMeta): void {
        if (!meta.isUserInteraction) return
        if (sizeSetting === 'logHeightPercent') {
            saveSetting(sizeSetting, layout[FIRST_PANEL_ID])
            return
        }
        // The panels haven't been redrawn yet, so the width comes from the new layout, not the first panel's element.
        const panelsWidth = (groupRef.current?.offsetWidth ?? 0) - (separatorRef.current?.offsetWidth ?? 0)
        const width = Math.round((layout[FIRST_PANEL_ID] / 100) * panelsWidth)
        saveSetting(sizeSetting, Math.min(Math.max(width, split.firstMin), split.firstMax ?? width))
    }

    return (
        <Group
            className={className}
            elementRef={groupRef}
            orientation={split.orientation}
            resizeTargetMinimumSize={{ coarse: 20, fine: 8 }}
            onLayoutChanged={saveSize}
        >
            <Panel
                id={FIRST_PANEL_ID}
                className="flex"
                style={{ overflow: 'hidden' }}
                defaultSize={isVertical ? `${savedSize}%` : savedSize}
                minSize={split.firstMin}
                maxSize={split.firstMax}
                groupResizeBehavior={isVertical ? 'preserve-relative-size' : 'preserve-pixel-size'}
            >
                {first}
            </Panel>
            <Separator
                className={isVertical ? 'h-px bg-line' : 'w-px bg-line'}
                elementRef={separatorRef}
                aria-label={separatorLabel}
                disableDoubleClick
            />
            <Panel className="flex" style={{ overflow: 'hidden' }} minSize={split.secondMin}>
                {second}
            </Panel>
        </Group>
    )
}

import { useId, type ReactNode } from 'react'

// Small drawings of what each choice of a layout setting looks like, 120 by 60 units.

function Picture({ children }: { children: ReactNode }): React.JSX.Element {
    return (
        <svg className="block h-15 w-full" viewBox="0 0 120 60" aria-hidden="true">
            <rect x="0.5" y="0.5" width="119" height="59" rx="3" className="fill-canvas stroke-line-strong" />
            {children}
        </svg>
    )
}

function TextLine({
    x,
    y,
    width,
    className = 'fill-line-strong'
}: {
    x: number
    y: number
    width: number
    className?: string
}): React.JSX.Element {
    return <rect x={x} y={y} width={width} height="4" rx="2" className={className} />
}

function Window({ theme }: { theme: 'light' | 'dark' }): React.JSX.Element {
    const canvas = theme === 'light' ? 'fill-light-canvas' : 'fill-dark-canvas'
    const sunken = theme === 'light' ? 'fill-light-sunken' : 'fill-dark-sunken'
    const line = theme === 'light' ? 'fill-light-line' : 'fill-dark-line'
    return (
        <>
            <rect x="1" y="1" width="118" height="58" rx="2.5" className={canvas} />
            <rect x="1" y="1" width="118" height="10" className={sunken} />
            <rect x="1" y="11" width="32" height="48" className={sunken} />
            <TextLine x={6} y={17} width={20} className={line} />
            <TextLine x={6} y={25} width={16} className={line} />
            <TextLine x={40} y={17} width={60} className={line} />
            <TextLine x={40} y={25} width={70} className={line} />
            <TextLine x={40} y={33} width={52} className={line} />
        </>
    )
}

export function SystemTheme(): React.JSX.Element {
    const clipId = useId()
    return (
        <Picture>
            <clipPath id={clipId}>
                <polygon points="80,0 120,0 120,60 40,60" />
            </clipPath>
            <Window theme="light" />
            <g clipPath={`url(#${clipId})`}>
                <Window theme="dark" />
            </g>
        </Picture>
    )
}

export function LightTheme(): React.JSX.Element {
    return (
        <Picture>
            <Window theme="light" />
        </Picture>
    )
}

export function DarkTheme(): React.JSX.Element {
    return (
        <Picture>
            <Window theme="dark" />
        </Picture>
    )
}

export function TwoFileLists(): React.JSX.Element {
    return (
        <Picture>
            {[6, 32].map((top) => (
                <g key={top}>
                    <rect x="6" y={top} width="108" height="22" rx="2" className="fill-sunken" />
                    <TextLine x={11} y={top + 5} width={40} className="fill-ink-3" />
                    <TextLine x={11} y={top + 13} width={70} />
                </g>
            ))}
        </Picture>
    )
}

export function FileChecklist(): React.JSX.Element {
    return (
        <Picture>
            {[9, 21, 33, 45].map((top, index) => (
                <g key={top}>
                    <rect
                        x="10.5"
                        y={top - 0.5}
                        width="7"
                        height="7"
                        rx="1.5"
                        className={index < 2 ? 'fill-ink-2 stroke-ink-2' : 'fill-none stroke-ink-3'}
                    />
                    <TextLine x={24} y={top + 1} width={[60, 74, 48, 66][index]} />
                </g>
            ))}
        </Picture>
    )
}

export function ConflictBlocks(): React.JSX.Element {
    return (
        <Picture>
            <TextLine x={8} y={7} width={70} />
            <rect x="6" y="15" width="108" height="14" className="fill-ours-tint" />
            <TextLine x={10} y={20} width={56} className="fill-ours" />
            <rect x="6" y="29" width="108" height="14" className="fill-theirs-tint" />
            <TextLine x={10} y={34} width={64} className="fill-theirs" />
            <TextLine x={8} y={49} width={84} />
        </Picture>
    )
}

export function ConflictPanes(): React.JSX.Element {
    return (
        <Picture>
            <rect x="6" y="6" width="34" height="48" rx="2" className="fill-ours-tint" />
            <rect x="43" y="6" width="34" height="48" rx="2" className="fill-sunken" />
            <rect x="80" y="6" width="34" height="48" rx="2" className="fill-theirs-tint" />
            {[12, 20, 28].map((top) => (
                <g key={top}>
                    <TextLine x={10} y={top} width={22} className="fill-ours" />
                    <TextLine x={47} y={top} width={24} />
                    <TextLine x={84} y={top} width={20} className="fill-theirs" />
                </g>
            ))}
        </Picture>
    )
}

export function LogWithGraph(): React.JSX.Element {
    return (
        <Picture>
            <path d="M14 10v42" className="fill-none stroke-lane-0" strokeWidth="2" />
            <path
                d="M14 22c0 7 12 5 12 12v6c0 5-12 4-12 10"
                className="fill-none stroke-lane-1"
                strokeWidth="2"
            />
            <circle cx="14" cy="12" r="3.5" className="fill-lane-0" />
            <circle cx="26" cy="36" r="3.5" className="fill-lane-1" />
            <circle cx="14" cy="50" r="3.5" className="fill-lane-0" />
            <TextLine x={38} y={10} width={64} />
            <TextLine x={38} y={34} width={52} />
            <TextLine x={38} y={48} width={60} />
        </Picture>
    )
}

export function LogWithoutGraph(): React.JSX.Element {
    return (
        <Picture>
            {[10, 22, 34, 46].map((top, index) => (
                <TextLine key={top} x={10} y={top} width={[84, 66, 76, 58][index]} />
            ))}
        </Picture>
    )
}

export function DetailUnderLog(): React.JSX.Element {
    return (
        <Picture>
            <rect x="6" y="6" width="108" height="24" rx="2" className="fill-sunken" />
            <TextLine x={11} y={11} width={70} />
            <TextLine x={11} y={19} width={56} />
            <rect x="6" y="34" width="108" height="20" rx="2" className="fill-selected" />
            <TextLine x={11} y={40} width={44} className="fill-ink-3" />
        </Picture>
    )
}

export function DetailRightOfLog(): React.JSX.Element {
    return (
        <Picture>
            <rect x="6" y="6" width="66" height="48" rx="2" className="fill-sunken" />
            <TextLine x={11} y={12} width={50} />
            <TextLine x={11} y={20} width={40} />
            <TextLine x={11} y={28} width={46} />
            <rect x="76" y="6" width="38" height="48" rx="2" className="fill-selected" />
            <TextLine x={81} y={12} width={26} className="fill-ink-3" />
        </Picture>
    )
}

export function CommitsInTwoTabs(): React.JSX.Element {
    return (
        <Picture>
            <rect x="6" y="6" width="36" height="11" rx="2" className="fill-selected" />
            <TextLine x={10} y={9.5} width={26} className="fill-ink-3" />
            <TextLine x={48} y={9.5} width={26} />
            <TextLine x={8} y={26} width={80} />
            <TextLine x={8} y={36} width={64} />
            <TextLine x={8} y={46} width={72} />
        </Picture>
    )
}

export function CommitsInOneList(): React.JSX.Element {
    return (
        <Picture>
            {[12, 24, 36, 48].map((top, index) => (
                <g key={top}>
                    <path
                        d={index % 2 === 0 ? `M16 ${top - 3}l-5 3 5 3` : `M11 ${top - 3}l5 3-5 3`}
                        className="fill-none stroke-ink-3"
                        strokeWidth="1.5"
                    />
                    <TextLine x={22} y={top - 2} width={[70, 58, 76, 50][index]} />
                </g>
            ))}
        </Picture>
    )
}

export function OneList(): React.JSX.Element {
    return (
        <Picture>
            {[10, 22, 34, 46].map((top, index) => (
                <g key={top}>
                    <circle cx="13" cy={top + 2} r="2.5" className="fill-ink-3" />
                    <TextLine x={20} y={top} width={[44, 60, 52, 38][index]} />
                </g>
            ))}
        </Picture>
    )
}

export function GroupedList(): React.JSX.Element {
    return (
        <Picture>
            {[
                { top: 8, rows: [18, 28] },
                { top: 38, rows: [48] }
            ].map(({ top, rows }) => (
                <g key={top}>
                    <path d={`M10 ${top}l3 3 3-3`} className="fill-none stroke-ink-2" strokeWidth="1.5" />
                    <TextLine x={20} y={top - 1} width={30} className="fill-ink-3" />
                    {rows.map((rowTop) => (
                        <TextLine key={rowTop} x={28} y={rowTop} width={rowTop === 28 ? 40 : 52} />
                    ))}
                </g>
            ))}
        </Picture>
    )
}

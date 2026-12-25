export interface TextRun {
    text: string
    // Utility classes written out in full, so Tailwind finds them and puts the theme colors in the CSS.
    className: string
}

const COLOR_CLASSES: Record<number, string> = {
    31: 'text-danger',
    32: 'text-ok',
    33: 'text-lamp',
    34: 'text-info',
    35: 'text-theirs',
    36: 'text-lane-1'
}

interface Style {
    color: string
    isBold: boolean
}

function applyCodes(style: Style, parameters: string): Style {
    const codes = parameters.split(';').map(Number)
    let { color, isBold } = style
    for (let index = 0; index < codes.length; index++) {
        const code = codes[index]
        if (code === 0) {
            color = ''
            isBold = false
        } else if (code === 1) isBold = true
        else if (code === 22) isBold = false
        else if (code === 38 || code === 48) {
            // The numbers of a 256 color or RGB color aren't codes of their own.
            if (code === 38) color = ''
            index += codes[index + 1] === 5 ? 2 : codes[index + 1] === 2 ? 4 : 0
        } else if ((code >= 30 && code <= 39) || (code >= 90 && code <= 97)) {
            // Bright colors are 60 above the normal ones.
            color = COLOR_CLASSES[code >= 90 ? code - 60 : code] ?? ''
        }
    }
    return { color, isBold }
}

// An escape code: ESC, [, parameters and a final character.
const ESCAPE_SEQUENCE = new RegExp(`(${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~])`)

/** Splits output holding SGR color codes into runs of one style each. Other escape codes are left out. */
export function ansiRuns(output: string): TextRun[] {
    const runs: TextRun[] = []
    let style: Style = { color: '', isBold: false }
    // The odd parts are the escape codes.
    output.split(ESCAPE_SEQUENCE).forEach((part, index) => {
        if (index % 2 === 1) {
            if (part.endsWith('m')) style = applyCodes(style, part.slice(2, -1))
            return
        }
        if (part === '') return
        const className = [style.color, style.isBold ? 'font-semibold' : ''].filter(Boolean).join(' ')
        const last = runs.at(-1)
        if (last?.className === className) last.text += part
        else runs.push({ text: part, className })
    })
    return runs
}

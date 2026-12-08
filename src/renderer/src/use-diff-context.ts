import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FileDiff, FileSource } from '../../shared/repository-types'
import { diffPieces, toFileText, type DiffPiece, type FileText, type LineRange } from './diff-context'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

export interface DiffContext {
    pieces: DiffPiece[]
    // Shows more unchanged lines. They stay shown until another file, or one with no text, is shown.
    reveal(range: LineRange): void
}

function sourceKeyOf(source: FileSource | null): string | null {
    if (source === null) return null
    return source.kind === 'working-tree' ? `working-tree:${source.path}` : `object:${source.objectName}`
}

interface RevealedLines {
    sourceKey: string | null
    ranges: LineRange[]
}

interface LoadedFile {
    sourceKey: string | null
    // The diff the file was read for. A newer diff reads the file again.
    diff: FileDiff
    file: FileText
}

/** A diff's hunks with the unchanged lines around them, read from the diff's new side when they are shown. */
export function useDiffContext(diff: FileDiff | null, showWholeFile: boolean): DiffContext {
    const textDiff = diff?.kind === 'text' ? diff : null
    const newSource = textDiff?.newSource ?? null
    const newLineCount = textDiff?.newLineCount ?? null
    const sourceKey = sourceKeyOf(newSource)
    const [revealed, setRevealed] = useState<RevealedLines>({ sourceKey: null, ranges: [] })
    const [loaded, setLoaded] = useState<LoadedFile | null>(null)
    // A diff of another file, or one with no text, hides the lines shown in the last one.
    if (revealed.sourceKey !== sourceKey) setRevealed({ sourceKey, ranges: [] })

    const ranges = useMemo(() => {
        if (showWholeFile && newLineCount !== null) return [{ first: 1, last: newLineCount }]
        return revealed.sourceKey === sourceKey ? revealed.ranges : []
    }, [showWholeFile, newLineCount, revealed, sourceKey])
    const isFileNeeded = ranges.length > 0

    useEffect(() => {
        if (!isFileNeeded || textDiff === null || newSource === null || loaded?.diff === textDiff) return
        let isCurrent = true
        window.api.readFileSource(newSource).then(
            (text) => {
                if (isCurrent) setLoaded({ sourceKey, diff: textDiff, file: toFileText(text) })
            },
            (error) => {
                if (isCurrent) raiseNotification('error', errorMessage(error))
            }
        )
        return () => {
            isCurrent = false
        }
    }, [isFileNeeded, textDiff, newSource, sourceKey, loaded])

    // While the file is read again for a newer diff, the lines read before stay shown.
    const file = loaded?.sourceKey === sourceKey ? loaded.file : null
    const pieces = useMemo(
        () => (textDiff === null ? [] : diffPieces(textDiff.hunks, newLineCount, file, ranges)),
        [textDiff, newLineCount, file, ranges]
    )
    const reveal = useCallback(
        (range: LineRange) =>
            setRevealed((previous) => ({
                sourceKey,
                ranges: [...(previous.sourceKey === sourceKey ? previous.ranges : []), range]
            })),
        [sourceKey]
    )
    return { pieces, reveal }
}

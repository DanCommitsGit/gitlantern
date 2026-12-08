import { useEffect, useEffectEvent, useState } from 'react'

function isFileDrag(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes('Files') === true
}

/**
 * While `isEnabled`, lets files and folders be dropped anywhere on the window and calls `onDrop` with their paths.
 * Returns whether files are being dragged over the window.
 */
export function useFileDrop(isEnabled: boolean, onDrop: (paths: string[]) => void): boolean {
    const [isDragging, setIsDragging] = useState(false)
    const onDropLatest = useEffectEvent(onDrop)

    useEffect(() => {
        if (!isEnabled) return
        // dragenter and dragleave fire for each element the pointer crosses, so the drag has left the window only
        // when every enter has been matched by a leave.
        let enteredCount = 0

        function enter(event: DragEvent): void {
            if (!isFileDrag(event)) return
            enteredCount += 1
            setIsDragging(true)
        }
        function leave(event: DragEvent): void {
            if (!isFileDrag(event)) return
            enteredCount = Math.max(0, enteredCount - 1)
            if (enteredCount === 0) setIsDragging(false)
        }
        function over(event: DragEvent): void {
            if (!isFileDrag(event) || event.dataTransfer === null) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
        }
        function drop(event: DragEvent): void {
            if (!isFileDrag(event) || event.dataTransfer === null) return
            event.preventDefault()
            enteredCount = 0
            setIsDragging(false)
            onDropLatest([...event.dataTransfer.files].map((file) => window.api.pathOfFile(file)))
        }

        window.addEventListener('dragenter', enter)
        window.addEventListener('dragleave', leave)
        window.addEventListener('dragover', over)
        window.addEventListener('drop', drop)
        return () => {
            window.removeEventListener('dragenter', enter)
            window.removeEventListener('dragleave', leave)
            window.removeEventListener('dragover', over)
            window.removeEventListener('drop', drop)
            setIsDragging(false)
        }
    }, [isEnabled])

    return isDragging
}

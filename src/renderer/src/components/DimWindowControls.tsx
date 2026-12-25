import { useEffect } from 'react'
import { addOpenDialog, isDialogOpen } from '../open-dialogs'

/** While mounted, the window controls are tinted like the dialog scrim. */
export function DimWindowControls(): null {
    useEffect(() => {
        const removeOpenDialog = addOpenDialog()
        void window.api.setDialogOpen(true)
        return () => {
            removeOpenDialog()
            // Another dialog can still be open under this one.
            void window.api.setDialogOpen(isDialogOpen())
        }
    }, [])
    return null
}

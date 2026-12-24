import { useEffect } from 'react'
import { addOpenDialog } from '../open-dialogs'

/** While mounted, the window controls are tinted like the dialog scrim. */
export function DimWindowControls(): null {
    useEffect(() => {
        const removeOpenDialog = addOpenDialog()
        void window.api.setDialogOpen(true)
        return () => {
            removeOpenDialog()
            void window.api.setDialogOpen(false)
        }
    }, [])
    return null
}

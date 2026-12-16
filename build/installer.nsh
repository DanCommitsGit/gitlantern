; Changes to electron-builder's Windows installer: puts the version in the title bar, relabels the who-to-install-for
; page, adds a page for choosing shortcuts and the "Open in GitLantern" entry in the Explorer right-click menu for folders
; and drives, and removes that entry on uninstall.

; Runs MACRO for each Explorer menu key under ROOT. Their root is SHELL_CONTEXT: HKCU for an install for one user, HKLM
; for all users.
!macro forEachExplorerMenuKey MACRO ROOT
  !insertmacro ${MACRO} ${ROOT} "Software\Classes\Directory\shell\${PRODUCT_NAME}"
  !insertmacro ${MACRO} ${ROOT} "Software\Classes\Directory\Background\shell\${PRODUCT_NAME}"
  !insertmacro ${MACRO} ${ROOT} "Software\Classes\Drive\shell\${PRODUCT_NAME}"
!macroend

!macro deleteExplorerMenuKey ROOT KEY
  DeleteRegKey ${ROOT} "${KEY}"
!macroend

; The uninstaller that runs during an update keeps the entry, because updates never show the page that sets it.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    !insertmacro forEachExplorerMenuKey deleteExplorerMenuKey SHELL_CONTEXT
  ${endIf}
!macroend

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh

  Caption "${PRODUCT_NAME} ${VERSION} Setup"

  ; "1" while the matching box is ticked. Silent installs never show the page, so they add everything.
  Var createDesktopShortcut
  Var desktopShortcutCheckbox
  Var createStartMenuShortcut
  Var startMenuShortcutCheckbox
  Var addExplorerMenu
  Var explorerMenuCheckbox

  !macro customInit
    StrCpy $createDesktopShortcut "1"
    StrCpy $createStartMenuShortcut "1"
    StrCpy $addExplorerMenu "1"
  !macroend

  !macro writeExplorerMenuKey ROOT KEY
    WriteRegStr ${ROOT} "${KEY}" "" "Open in ${PRODUCT_NAME}"
    WriteRegStr ${ROOT} "${KEY}" "Icon" "$appExe"
    ; Explorer replaces %V with the folder's path.
    WriteRegStr ${ROOT} "${KEY}\command" "" '"$appExe" "%V"'
  !macroend

  ; electron-builder inserts this hook just before the who-to-install-for page, so the SHOW callback set here applies to
  ; that page.
  !macro customWelcomePage
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW installModePageShow
  !macroend

  !macro customPageAfterChangeDir
    ; Disables Back (control 3) in the elevated installer, where "Choose install location" is the first page and Back
    ; would only close it. NSIS calls this on every change to the folder text, including when the page opens.
    Function .onVerifyInstDir
      ${if} ${UAC_IsInnerInstance}
        Push $0
        GetDlgItem $0 $HWNDPARENT 3
        EnableWindow $0 0
        Pop $0
      ${endIf}
    FunctionEnd

    ; Defined here because $MultiUser.InstallModePage.CurrentUser is declared after customWelcomePage is inserted.
    Function installModePageShow
      SendMessage $MultiUser.InstallModePage.CurrentUser ${WM_SETTEXT} 0 "STR:Only for &me (recommended)"
    FunctionEnd

    Page custom shortcutsPageCreate shortcutsPageLeave

    Function shortcutsPageCreate
      ; Updates keep the shortcuts the user already has.
      ${if} ${isUpdated}
        Abort
      ${endIf}

      !insertmacro MUI_HEADER_TEXT "Shortcuts" "Choose which shortcuts to add."
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateCheckbox} 0 0 100% 12u "Create a desktop shortcut"
      Pop $desktopShortcutCheckbox
      ${if} $createDesktopShortcut == "1"
        ${NSD_Check} $desktopShortcutCheckbox
      ${endIf}
      ${NSD_CreateCheckbox} 0 16u 100% 12u "Create a Start menu shortcut"
      Pop $startMenuShortcutCheckbox
      ${if} $createStartMenuShortcut == "1"
        ${NSD_Check} $startMenuShortcutCheckbox
      ${endIf}
      ${NSD_CreateCheckbox} 0 32u 100% 12u "Add $\"Open in ${PRODUCT_NAME}$\" to the folder right-click menu"
      Pop $explorerMenuCheckbox
      ${if} $addExplorerMenu == "1"
        ${NSD_Check} $explorerMenuCheckbox
      ${endIf}
      nsDialogs::Show
    FunctionEnd

    Function shortcutsPageLeave
      ${NSD_GetState} $desktopShortcutCheckbox $0
      ${if} $0 == ${BST_CHECKED}
        StrCpy $createDesktopShortcut "1"
      ${else}
        StrCpy $createDesktopShortcut "0"
      ${endIf}
      ${NSD_GetState} $startMenuShortcutCheckbox $0
      ${if} $0 == ${BST_CHECKED}
        StrCpy $createStartMenuShortcut "1"
      ${else}
        StrCpy $createStartMenuShortcut "0"
      ${endIf}
      ${NSD_GetState} $explorerMenuCheckbox $0
      ${if} $0 == ${BST_CHECKED}
        StrCpy $addExplorerMenu "1"
      ${else}
        StrCpy $addExplorerMenu "0"
      ${endIf}
    FunctionEnd
  !macroend

  ; On a fresh install, electron-builder has already created both shortcuts.
  !macro customInstall
    ${if} $createDesktopShortcut == "0"
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endIf}
    ${if} $createStartMenuShortcut == "0"
      WinShell::UninstShortcut "$newStartMenuLink"
      Delete "$newStartMenuLink"
      ; electron-builder starts the app through the Start menu shortcut when it exists, and the program otherwise.
      StrCpy $launchLink "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${endIf}

    ; On update the entry is left as the user chose it.
    ${ifNot} ${isUpdated}
      ${if} $addExplorerMenu == "1"
        !insertmacro forEachExplorerMenuKey writeExplorerMenuKey SHELL_CONTEXT
      ${else}
        !insertmacro forEachExplorerMenuKey deleteExplorerMenuKey SHELL_CONTEXT
      ${endIf}
      ; Switching from an install for one user to one for all users leaves the old per-user entry. It points at the
      ; removed program, and HKCU entries override HKLM ones.
      ${if} $installMode == "all"
        !insertmacro forEachExplorerMenuKey deleteExplorerMenuKey HKEY_CURRENT_USER
      ${endIf}
    ${endIf}
  !macroend
!endif

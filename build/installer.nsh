; Changes to electron-builder's Windows installer: relabels the who-to-install-for page and adds a desktop shortcut page.

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh

  ; "1" while the desktop shortcut box is ticked. Silent installs never show the page, so they create the shortcut.
  Var createDesktopShortcut
  Var desktopShortcutCheckbox

  !macro customInit
    StrCpy $createDesktopShortcut "1"
  !macroend

  ; electron-builder inserts this hook just before the who-to-install-for page, so the SHOW callback set here applies to
  ; that page.
  !macro customWelcomePage
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW installModePageShow
  !macroend

  !macro customPageAfterChangeDir
    ; Defined here because $MultiUser.InstallModePage.CurrentUser is declared after customWelcomePage is inserted.
    Function installModePageShow
      SendMessage $MultiUser.InstallModePage.CurrentUser ${WM_SETTEXT} 0 "STR:Only for &me (recommended)"
    FunctionEnd

    Page custom desktopShortcutPageCreate desktopShortcutPageLeave

    Function desktopShortcutPageCreate
      ; Updates keep the shortcuts the user already has.
      ${if} ${isUpdated}
        Abort
      ${endIf}

      !insertmacro MUI_HEADER_TEXT "Desktop shortcut" "Choose whether to add ${PRODUCT_NAME} to the desktop."
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateCheckbox} 0 0 100% 12u "Create a desktop shortcut"
      Pop $desktopShortcutCheckbox
      ${if} $createDesktopShortcut == "1"
        ${NSD_Check} $desktopShortcutCheckbox
      ${endIf}
      nsDialogs::Show
    FunctionEnd

    Function desktopShortcutPageLeave
      ${NSD_GetState} $desktopShortcutCheckbox $createDesktopShortcut
      ${if} $createDesktopShortcut == ${BST_CHECKED}
        StrCpy $createDesktopShortcut "1"
      ${else}
        StrCpy $createDesktopShortcut "0"
      ${endIf}
    FunctionEnd
  !macroend

  ; electron-builder creates the desktop shortcut before this runs.
  !macro customInstall
    ${if} $createDesktopShortcut == "0"
      WinShell::UninstShortcut "$newDesktopLink"
      Delete "$newDesktopLink"
    ${endIf}
  !macroend
!endif

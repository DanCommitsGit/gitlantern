; Changes to electron-builder's Windows installer: relabels the who-to-install-for page and adds a page for choosing shortcuts.

!ifndef BUILD_UNINSTALLER
  !include nsDialogs.nsh

  ; "1" while the matching box is ticked. Silent installs never show the page, so they create both shortcuts.
  Var createDesktopShortcut
  Var desktopShortcutCheckbox
  Var createStartMenuShortcut
  Var startMenuShortcutCheckbox

  !macro customInit
    StrCpy $createDesktopShortcut "1"
    StrCpy $createStartMenuShortcut "1"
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
  !macroend
!endif

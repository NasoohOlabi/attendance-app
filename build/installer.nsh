!macro customInstall
  # NSIS just replaced installer.exe. Older updaters and manual installs can
  # leave a blockmap for a different version. Let the updater fetch a fresh
  # one unless this install came with a matching pending blockmap.
  Push $0
  ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $0
  ${If} $EXEDIR != "$0\pending"
  ${OrIfNot} ${FileExists} "$EXEDIR\current.blockmap"
    Delete "$0\current.blockmap"
  ${EndIf}
  Pop $0
!macroend

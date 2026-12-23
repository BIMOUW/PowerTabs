; Pindahkan pemasangan lama (install.ps1) ke lokasi setup, dan rapikan autostart.
!macro NSIS_HOOK_POSTINSTALL
  ${If} "$INSTDIR" != "$LOCALAPPDATA\Programs\PowerTabs"
    Delete "$LOCALAPPDATA\Programs\PowerTabs\PowerTabs.exe"
    Delete "$LOCALAPPDATA\Programs\PowerTabs\WebView2Loader.dll"
    RMDir "$LOCALAPPDATA\Programs\PowerTabs"
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PowerTabs"
  ${If} $0 != ""
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PowerTabs" '"$INSTDIR\${MAINBINARYNAME}.exe"'
  ${EndIf}
!macroend
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "PowerTabs"
  ${EndIf}
!macroend

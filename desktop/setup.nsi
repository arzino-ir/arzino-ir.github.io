Unicode true
Name "Arzino"
OutFile "Arzino-Setup.exe"
Icon "arzino.ico"
UninstallIcon "arzino.ico"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Arzino"
SetCompressor /SOLID lzma
ShowInstDetails nevershow
AutoCloseWindow true
VIProductVersion "1.0.0.0"
VIAddVersionKey "ProductName" "Arzino"
VIAddVersionKey "FileDescription" "Arzino"
VIAddVersionKey "FileVersion" "1.0.0.0"
VIAddVersionKey "LegalCopyright" "Arzino"
!define URL "https://arzino-ir.github.io/?desktop"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Arzino"
Var Browser

Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

# opens the site in its own window with Edge or Chrome; without either, in the default browser
!macro Try path
  StrCmp $Browser "" 0 +3
  IfFileExists "${path}" 0 +2
  StrCpy $Browser "${path}"
!macroend
!macro Link file
  StrCmp $Browser "" +3
  CreateShortcut "${file}" "$Browser" "--app=${URL}" "$INSTDIR\arzino.ico"
  Goto +2
  CreateShortcut "${file}" "$WINDIR\explorer.exe" '"${URL}"' "$INSTDIR\arzino.ico"
!macroend

Section
  SetOutPath "$INSTDIR"
  File "arzino.ico"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  StrCpy $Browser ""
  !insertmacro Try "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  !insertmacro Try "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  !insertmacro Try "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  !insertmacro Try "$PROGRAMFILES32\Google\Chrome\Application\chrome.exe"
  !insertmacro Try "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  !insertmacro Link "$DESKTOP\Arzino.lnk"
  !insertmacro Link "$SMPROGRAMS\Arzino.lnk"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Arzino"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\arzino.ico"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "Publisher" "Arzino"
SectionEnd

Function .onInstSuccess
  Exec '"$WINDIR\explorer.exe" "$DESKTOP\Arzino.lnk"'
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\Arzino.lnk"
  Delete "$SMPROGRAMS\Arzino.lnk"
  Delete "$INSTDIR\arzino.ico"
  Delete "$INSTDIR\uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
SectionEnd

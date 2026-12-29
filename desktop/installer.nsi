; Installer für Cockpit (Windows 10/11, 64 Bit). Installiert nur für den angemeldeten Benutzer, ohne Administratorrechte.
; Gebaut mit makensis aus dem Ordner dist/win-unpacked (siehe scripts/installer.mjs).
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!ifndef SRC
  !define SRC "dist\win-unpacked"
!endif
!ifndef OUT
  !define OUT "dist\Cockpit-Setup.exe"
!endif

Name "Cockpit"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Cockpit"
InstallDirRegKey HKCU "Software\Cockpit" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Cockpit ${VERSION}"

!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Cockpit.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Cockpit jetzt starten"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  ; läuft Cockpit noch (Update), vorher beenden lassen
  FindWindow $0 "" "Cockpit"
  StrCmp $0 0 done
  MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "Cockpit läuft noch und muss für die Installation beendet werden.$\nBitte Cockpit schließen und dann mit OK fortfahren." IDOK done
  Abort
  done:
FunctionEnd

Section "Cockpit"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  File "/oname=$INSTDIR\Cockpit.ico" "assets\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Cockpit"
  CreateShortcut "$SMPROGRAMS\Cockpit\Cockpit.lnk" "$INSTDIR\Cockpit.exe" "" "$INSTDIR\Cockpit.ico"
  CreateShortcut "$DESKTOP\Cockpit.lnk" "$INSTDIR\Cockpit.exe" "" "$INSTDIR\Cockpit.ico"
  WriteRegStr HKCU "Software\Cockpit" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "DisplayName" "Cockpit"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "DisplayIcon" "$INSTDIR\Cockpit.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "Publisher" "Pause IT"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit" "NoRepair" 1
SectionEnd

Section "Uninstall"
  ; Die Daten (Datenbank, Anhänge, Sicherungen) liegen in %APPDATA%\Cockpit und bleiben beim Deinstallieren erhalten.
  RMDir /r "$INSTDIR"
  Delete "$SMPROGRAMS\Cockpit\Cockpit.lnk"
  RMDir "$SMPROGRAMS\Cockpit"
  Delete "$DESKTOP\Cockpit.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Cockpit"
  DeleteRegKey HKCU "Software\Cockpit"
SectionEnd

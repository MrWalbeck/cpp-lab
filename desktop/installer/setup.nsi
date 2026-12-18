Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
Name "Cpp Lab"
Caption "Cpp Lab Setup"
OutFile "${SETUP_OUT}"
InstallDir "$LOCALAPPDATA\Programs\Cpp Lab"
InstallDirRegKey HKCU "Software\Cpp Lab" "InstallDir"
RequestExecutionLevel user
SetCompressor bzip2
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "Cpp Lab ${APP_VERSION} Preview"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Cpp Lab"
VIAddVersionKey "FileDescription" "Cpp Lab Windows Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Syed Rameez Haider Rizvi"
!define MUI_ABORTWARNING
!define MUI_ICON "${ASSETS}\cpp-lab.ico"
!define MUI_UNICON "${ASSETS}\cpp-lab.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ASSETS}\sidebar.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${ASSETS}\header.bmp"
!define MUI_WELCOMEPAGE_TITLE "Welcome to Cpp Lab Setup"
!define MUI_WELCOMEPAGE_TEXT "Install the Windows preview of Cpp Lab.$\r$\n$\r$\nLessons, practice, and the C++ compiler work offline. You can choose where to install and which shortcuts to add.$\r$\n$\r$\nClick Next to continue."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Cpp Lab is ready"
!define MUI_FINISHPAGE_TEXT "Setup finished. You can open your lab now or launch it from a shortcut later."
!define MUI_FINISHPAGE_RUN "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Cpp Lab"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP "This preview requires x64 Windows."
  Abort
 ${EndIf}
 SetShellVarContext current
FunctionEnd

Section "Cpp Lab (required)" Core
 SectionIn RO
 SetOutPath "$INSTDIR\cpp-lab-runtime"
 File /r "${APP_DIR}\*.*"
 WriteUninstaller "$INSTDIR\Uninstall Cpp Lab.exe"
 WriteRegStr HKCU "Software\Cpp Lab" "InstallDir" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "DisplayName" "Cpp Lab"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "DisplayVersion" "${APP_VERSION}"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "Publisher" "Syed Rameez Haider Rizvi"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "DisplayIcon" "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "UninstallString" '"$INSTDIR\Uninstall Cpp Lab.exe"'
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "NoModify" 1
 WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab" "NoRepair" 1
SectionEnd

Section "Start Menu shortcut" StartShortcut
 CreateShortcut "$SMPROGRAMS\Cpp Lab.lnk" "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe"
SectionEnd
Section /o "Desktop shortcut" DesktopShortcut
 CreateShortcut "$DESKTOP\Cpp Lab.lnk" "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
 !insertmacro MUI_DESCRIPTION_TEXT ${Core} "Cpp Lab and its offline lessons and compiler."
 !insertmacro MUI_DESCRIPTION_TEXT ${StartShortcut} "Add Cpp Lab to the current user's Start Menu."
 !insertmacro MUI_DESCRIPTION_TEXT ${DesktopShortcut} "Add Cpp Lab to the current user's desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
 SetShellVarContext current
 Delete "$SMPROGRAMS\Cpp Lab.lnk"
 Delete "$DESKTOP\Cpp Lab.lnk"
 !include "${UNINSTALL_FILES}"
 Delete "$INSTDIR\Uninstall Cpp Lab.exe"
 RMDir "$INSTDIR\cpp-lab-runtime"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "Software\Cpp Lab"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\CppLab"
SectionEnd

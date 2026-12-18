Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "nsDialogs.nsh"
!include "Sections.nsh"
!include "FileFunc.nsh"
Name "Cpp Lab"
Caption "Cpp Lab Setup"
OutFile "${SETUP_OUT}"
InstallDir "$LOCALAPPDATA\Programs\Cpp Lab"
InstallDirRegKey HKCU "Software\Cpp Lab" "InstallDir"
RequestExecutionLevel user
SetCompressor bzip2
ShowInstDetails nevershow
ShowUninstDetails nevershow
SetFont "Segoe UI" 9
BrandingText "Cpp Lab ${APP_VERSION}"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Cpp Lab"
VIAddVersionKey "FileDescription" "Cpp Lab Windows Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Syed Rameez Haider Rizvi"
!define MUI_ABORTWARNING
!define MUI_BGCOLOR "F7EFE6"
!define MUI_TEXTCOLOR "29221E"
!define MUI_INSTFILESPAGE_COLORS "FFE6CE 2B211C"
!define MUI_ICON "${ASSETS}\cpp-lab.ico"
!define MUI_UNICON "${ASSETS}\cpp-lab.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ASSETS}\sidebar.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${ASSETS}\header.bmp"
!define MUI_WELCOMEPAGE_TITLE "Set up Cpp Lab"
!define MUI_WELCOMEPAGE_TEXT "Cpp Lab ${APP_VERSION} for Windows x64.$\r$\n$\r$\nWrite and run C++ offline. Practice with labs and draw class diagrams.$\r$\n$\r$\nChoose an install folder and the shortcuts you want. Setup installs for your Windows user only."
!insertmacro MUI_PAGE_WELCOME
Page custom CppFolder CppFolderLeave
Page custom CppShortcuts CppShortcutsLeave
!define MUI_PAGE_HEADER_TEXT "03 / Install Cpp Lab"
!define MUI_PAGE_HEADER_SUBTEXT "The offline workspace is being copied to this PC."
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Ready to code"
!define MUI_FINISHPAGE_TEXT "Cpp Lab is installed.$\r$\n$\r$\nOpen the Editor to write and run C++, or choose Class diagrams to explore a project. Your existing drafts, progress and settings stay in their current location."
!define MUI_FINISHPAGE_RUN "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe"
!define MUI_FINISHPAGE_RUN_NOTCHECKED
!define MUI_FINISHPAGE_RUN_TEXT "Open Cpp Lab"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Var ExistingInstall
Var FolderPath
Var StartCheck
Var DesktopCheck
Var StartChoice
Var DesktopChoice
Var DialogPanel
Var PanelTitle
Var PanelFont

Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP "Cpp Lab Setup requires 64-bit Windows (x64)."
  Abort
 ${EndIf}
 SetShellVarContext current
 StrCpy $StartChoice ${BST_CHECKED}
 StrCpy $DesktopChoice ${BST_UNCHECKED}
 StrCpy $ExistingInstall ""
 ReadRegStr $0 HKCU "Software\Cpp Lab" "InstallDir"
 ${If} $0 != ""
 ${AndIf} ${FileExists} "$0\cpp-lab-runtime\Cpp Lab.exe"
  StrCpy $ExistingInstall $0
  StrCpy $INSTDIR $0
  StrCpy $StartChoice ${BST_UNCHECKED}
  ${If} ${FileExists} "$SMPROGRAMS\Cpp Lab.lnk"
   StrCpy $StartChoice ${BST_CHECKED}
  ${EndIf}
  ${If} ${FileExists} "$DESKTOP\Cpp Lab.lnk"
   StrCpy $DesktopChoice ${BST_CHECKED}
  ${EndIf}
 ${EndIf}
FunctionEnd

!macro CppBody title
 nsDialogs::Create 1018
 Pop $DialogPanel
 ${If} $DialogPanel == error
  Abort
 ${EndIf}
 SetCtlColors $DialogPanel "29221E" "F7EFE6"
 ${NSD_CreateLabel} 12u 8u 88% 27u "${title}"
 Pop $PanelTitle
 CreateFont $PanelFont "Georgia" 16 700
 SendMessage $PanelTitle ${WM_SETFONT} $PanelFont 1
 SetCtlColors $PanelTitle "33241C" "F7EFE6"
!macroend

!macro CppCopy x y w h text
 ${NSD_CreateLabel} ${x} ${y} ${w} ${h} "${text}"
 Pop $0
 SetCtlColors $0 "5C4B40" "F7EFE6"
!macroend

Function CppFolder
 !insertmacro MUI_HEADER_TEXT "01 / Location" "Choose where Cpp Lab lives on this PC."
 !insertmacro CppBody "Install location"
 ${If} $ExistingInstall == ""
  !insertmacro CppCopy 12u 39u 86% 34u "Choose a folder for this Windows user. Your code and learning data are kept separately."
 ${Else}
  !insertmacro CppCopy 12u 39u 86% 34u "This update uses your current installation. Your code, progress, settings and backups stay where they are."
 ${EndIf}
 ${NSD_CreateDirRequest} 12u 78u 72% 15u "$INSTDIR"
 Pop $FolderPath
 ${If} $ExistingInstall == ""
  ${NSD_CreateBrowseButton} 80% 77u 17% 17u "Browse…"
  Pop $0
  ${NSD_OnClick} $0 CppBrowse
 ${Else}
  EnableWindow $FolderPath 0
 ${EndIf}
 !insertmacro CppCopy 12u 107u 86% 20u "CPP LAB  /  WINDOWS x64"
 nsDialogs::Show
FunctionEnd

Function CppBrowse
 Pop $0
 ${NSD_GetText} $FolderPath $0
 nsDialogs::SelectFolderDialog "Choose the Cpp Lab installation folder" "$0"
 Pop $0
 ${If} $0 != error
  ${NSD_SetText} $FolderPath "$0"
 ${EndIf}
FunctionEnd

Function CppFolderLeave
 ${If} $ExistingInstall != ""
  StrCpy $INSTDIR $ExistingInstall
  Return
 ${EndIf}
 ${NSD_GetText} $FolderPath $0
 ${GetRoot} "$0" $1
 ${If} $1 == ""
 ${OrIf} $0 == $1
  MessageBox MB_ICONEXCLAMATION "Choose a folder underneath a Windows drive, not the drive root."
  Abort
 ${EndIf}
 StrCpy $INSTDIR $0
FunctionEnd

Function CppShortcuts
 !insertmacro MUI_HEADER_TEXT "02 / Shortcuts" "Choose how to open Cpp Lab after setup."
 !insertmacro CppBody "Make it easy to find"
 ${NSD_CreateCheckbox} 12u 43u 84% 15u "Show in the Start menu"
 Pop $StartCheck
 ${NSD_SetState} $StartCheck $StartChoice
 SetCtlColors $StartCheck "29221E" "F7EFE6"
 !insertmacro CppCopy 24u 60u 83% 19u "Find Cpp Lab from Windows search."
 ${NSD_CreateCheckbox} 12u 84u 84% 15u "Add a desktop shortcut"
 Pop $DesktopCheck
 ${NSD_SetState} $DesktopCheck $DesktopChoice
 SetCtlColors $DesktopCheck "29221E" "F7EFE6"
 !insertmacro CppCopy 24u 102u 83% 25u "Keep a quick way back to the Editor."
 nsDialogs::Show
FunctionEnd

Function CppShortcutsLeave
 ${NSD_GetState} $StartCheck $StartChoice
 ${NSD_GetState} $DesktopCheck $DesktopChoice
FunctionEnd

Function .onInstSuccess
 Exec '"$INSTDIR\cpp-lab-runtime\Cpp Lab.exe" --cpplab-finish-upgrade'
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

Section -Shortcuts
 ${If} $StartChoice == ${BST_CHECKED}
  CreateShortcut "$SMPROGRAMS\Cpp Lab.lnk" "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe" "" "$INSTDIR\cpp-lab-runtime\resources\app\cpp-lab.ico"
 ${Else}
  Delete "$SMPROGRAMS\Cpp Lab.lnk"
 ${EndIf}
 ${If} $DesktopChoice == ${BST_CHECKED}
  CreateShortcut "$DESKTOP\Cpp Lab.lnk" "$INSTDIR\cpp-lab-runtime\Cpp Lab.exe" "" "$INSTDIR\cpp-lab-runtime\resources\app\cpp-lab.ico"
 ${Else}
  Delete "$DESKTOP\Cpp Lab.lnk"
 ${EndIf}
SectionEnd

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

; MD 查看器 NSIS 安装脚本（手工脚本，绕开 electron-builder 在 Linux 上提取卸载器需要 wine 的问题）
; 用法: makensis -DAPP_DIR=<win-unpacked目录> -DOUT_FILE=<输出exe> installer.nsi
Unicode True
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef APP_DIR
  !define APP_DIR "..\release\win-unpacked"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "..\release\MDViewer-Setup-1.3.4.exe"
!endif

Name "MD查看器"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\MDViewer"
InstallDirRegKey HKCU "Software\MDViewer" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "MD查看器 1.3.4"

Var AssocCheckbox
Var AssocState
Var CtxCheckbox
Var CtxState

!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
Page custom AssocPageCreate AssocPageLeave
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\MDViewer.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(RunNow)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
LangString AssocIntro ${LANG_SIMPCHINESE} "文件关联（可选）$\r$\n勾选后，.md 和 .markdown 文件将注册为用「MD查看器」打开。Windows 10/11 可能仍需你在「设置 → 默认应用」里确认一次。"
LangString AssocIntro ${LANG_ENGLISH} "File associations (optional)$\r$\nWhen checked, .md and .markdown files are registered to open with MD Viewer. Windows 10/11 may still ask you to confirm once in Settings > Default apps."
LangString AssocDefault ${LANG_SIMPCHINESE} "设为 .md / .markdown 默认打开方式"
LangString AssocDefault ${LANG_ENGLISH} "Set as default app for .md / .markdown"
LangString AssocCtx ${LANG_SIMPCHINESE} "添加资源管理器右键菜单「用 MD 查看器打开」"
LangString AssocCtx ${LANG_ENGLISH} "Add Explorer context menu 'Open with MD Viewer'"
LangString RunNow ${LANG_SIMPCHINESE} "立即运行 MD查看器"
LangString RunNow ${LANG_ENGLISH} "Run MD Viewer now"
LangString RunningMsg ${LANG_SIMPCHINESE} "检测到 MD查看器 正在运行。点「确定」将关闭它并覆盖升级（设置与数据保留），点「取消」退出安装。"
LangString RunningMsg ${LANG_ENGLISH} "MD Viewer is currently running. Click OK to close it and upgrade in place (settings and data are kept), or Cancel to exit setup."

Function .onInit
  StrCpy $AssocState 1
  StrCpy $CtxState 1
  ; 覆盖升级：检测旧版安装目录，默认填旧目录（仍可在目录页修改）
  ReadRegStr $0 HKCU "Software\MDViewer" "InstallDir"
  ${If} $0 == ""
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "InstallLocation"
  ${EndIf}
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd

Function AssocPageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 36u "$(AssocIntro)"
  Pop $1
  ${NSD_CreateCheckbox} 0 44u 100% 12u "$(AssocDefault)"
  Pop $AssocCheckbox
  ${If} $AssocState == 1
    ${NSD_Check} $AssocCheckbox
  ${EndIf}
  ${NSD_CreateCheckbox} 0 62u 100% 12u "$(AssocCtx)"
  Pop $CtxCheckbox
  ${If} $CtxState == 1
    ${NSD_Check} $CtxCheckbox
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function AssocPageLeave
  ${NSD_GetState} $AssocCheckbox $AssocState
  ${NSD_GetState} $CtxCheckbox $CtxState
FunctionEnd

Section "安装" SecMain
  ; 升级前若程序正在运行，提示后关闭进程再覆盖，避免文件占用
  nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq MDViewer.exe" /NH | find /I "MDViewer.exe"'
  Pop $0
  Pop $1
  ${If} $0 == 0
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$(RunningMsg)" IDOK +2
    Abort
    nsExec::Exec 'taskkill /IM MDViewer.exe /F'
    Sleep 800
  ${EndIf}
  SetOutPath "$INSTDIR"
  File /r "${APP_DIR}\*.*"
  ; 独立图标文件：关联/快捷方式都指向它，不依赖 exe 图标资源
  File "/oname=mdviewer.ico" "build\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\MD查看器.lnk" "$INSTDIR\MDViewer.exe" "" "$INSTDIR\mdviewer.ico" 0
  CreateDirectory "$SMPROGRAMS\MD查看器"
  CreateShortcut "$SMPROGRAMS\MD查看器\MD查看器.lnk" "$INSTDIR\MDViewer.exe" "" "$INSTDIR\mdviewer.ico" 0
  CreateShortcut "$SMPROGRAMS\MD查看器\卸载 MD查看器.lnk" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\MDViewer" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "DisplayName" "MD查看器 1.3.4"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "DisplayIcon" '"$INSTDIR\mdviewer.ico",0'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "Publisher" "YZG754"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "DisplayVersion" "1.3.4"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer" "InstallLocation" "$INSTDIR"

  ; ProgID 与图标始终注册（不勾默认时「打开方式」列表里也要有图标）；
  ; 图标指向独立 .ico 文件并加引号，安装目录含空格也能正确解析。
  ; 不写 UserChoice（系统保护），用户在系统设置选为默认后靠 DefaultIcon 显示。
  WriteRegStr HKCU "Software\Classes\MDViewer.md" "" "Markdown 文档"
  WriteRegStr HKCU "Software\Classes\MDViewer.md" "FriendlyTypeName" "Markdown 文档"
  WriteRegStr HKCU "Software\Classes\MDViewer.md\DefaultIcon" "" '"$INSTDIR\mdviewer.ico",0'
  WriteRegStr HKCU "Software\Classes\MDViewer.md\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\MDViewer.md\shell\open" "" "用 MD 查看器打开"
  WriteRegStr HKCU "Software\Classes\MDViewer.md\shell\open" "Icon" '"$INSTDIR\mdviewer.ico",0'
  WriteRegStr HKCU "Software\Classes\MDViewer.md\shell\open\command" "" '"$INSTDIR\MDViewer.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "MDViewer.md" ""
  WriteRegStr HKCU "Software\Classes\.markdown\OpenWithProgids" "MDViewer.md" ""
  WriteRegStr HKCU "Software\Classes\.md" "PerceivedType" "text"
  WriteRegStr HKCU "Software\Classes\.markdown" "PerceivedType" "text"
  WriteRegStr HKCU "Software\MDViewer\Capabilities" "ApplicationName" "MD查看器"
  WriteRegStr HKCU "Software\MDViewer\Capabilities" "ApplicationDescription" "Markdown 查看器"
  WriteRegStr HKCU "Software\MDViewer\Capabilities" "ApplicationIcon" '"$INSTDIR\mdviewer.ico",0'
  WriteRegStr HKCU "Software\MDViewer\Capabilities\FileAssociations" ".md" "MDViewer.md"
  WriteRegStr HKCU "Software\MDViewer\Capabilities\FileAssociations" ".markdown" "MDViewer.md"
  WriteRegStr HKCU "Software\RegisteredApplications" "MDViewer" "Software\MDViewer\Capabilities"
  ${If} $AssocState == 1
    WriteRegStr HKCU "Software\Classes\.md" "" "MDViewer.md"
    WriteRegStr HKCU "Software\Classes\.markdown" "" "MDViewer.md"
  ${EndIf}

  ${If} $CtxState == 1
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen" "" "用 MD 查看器打开"
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen" "Icon" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen\command" "" '"$INSTDIR\MDViewer.exe" "%1"'
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen" "" "用 MD 查看器打开"
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen" "Icon" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen\command" "" '"$INSTDIR\MDViewer.exe" "%1"'
  ${EndIf}
  ; 通知资源管理器关联/图标已变，刷新图标缓存（SHCNE_ASSOCCHANGED）
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\MD查看器.lnk"
  RMDir /r "$SMPROGRAMS\MD查看器"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MDViewer"
  DeleteRegKey HKCU "Software\Classes\MDViewer.md"
  DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "MDViewer.md"
  DeleteRegValue HKCU "Software\Classes\.markdown\OpenWithProgids" "MDViewer.md"
  ReadRegStr $0 HKCU "Software\Classes\.md" ""
  ${If} $0 == "MDViewer.md"
    DeleteRegValue HKCU "Software\Classes\.md" ""
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\.markdown" ""
  ${If} $0 == "MDViewer.md"
    DeleteRegValue HKCU "Software\Classes\.markdown" ""
  ${EndIf}
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen"
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen"
  DeleteRegValue HKCU "Software\RegisteredApplications" "MDViewer"
  DeleteRegKey HKCU "Software\MDViewer"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd

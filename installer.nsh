; Custom page: optional .md / .markdown file association (checkbox, default on)
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
Var AssocCheckbox
Var AssocState
Var CtxCheckbox
Var CtxState

!macro customInit
  StrCpy $AssocState 1
  StrCpy $CtxState 1
!macroend

!macro customPageAfterChangeDir
Function AssocPageCreate
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 36u "文件关联（可选）$\r$\n勾选后，.md 和 .markdown 文件将注册为用「MD查看器」打开。Windows 10/11 可能仍需你在「设置 → 默认应用」里确认一次。"
  Pop $1
  ${NSD_CreateCheckbox} 0 44u 100% 12u "设为 .md / .markdown 默认打开方式"
  Pop $AssocCheckbox
  ${If} $AssocState == 1
    ${NSD_Check} $AssocCheckbox
  ${EndIf}
  ${NSD_CreateCheckbox} 0 62u 100% 12u "添加资源管理器右键菜单「用 MD 查看器打开」"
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
  Page custom AssocPageCreate AssocPageLeave
!macroend

!macro customInstall
  ${If} $AssocState == 1
    ; ProgId
    WriteRegStr SHCTX "Software\Classes\MDViewer.md" "" "Markdown 文档"
    WriteRegStr SHCTX "Software\Classes\MDViewer.md\DefaultIcon" "" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr SHCTX "Software\Classes\MDViewer.md\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
    ; Extensions: default ProgId + OpenWithProgids entry
    WriteRegStr SHCTX "Software\Classes\.md" "" "MDViewer.md"
    WriteRegStr SHCTX "Software\Classes\.md\OpenWithProgids" "MDViewer.md" ""
    WriteRegStr SHCTX "Software\Classes\.markdown" "" "MDViewer.md"
    WriteRegStr SHCTX "Software\Classes\.markdown\OpenWithProgids" "MDViewer.md" ""
    ; Capabilities so it shows up in Windows "Default apps"
    WriteRegStr SHCTX "Software\MDViewer\Capabilities" "ApplicationName" "MD查看器"
    WriteRegStr SHCTX "Software\MDViewer\Capabilities" "ApplicationDescription" "Markdown 查看器"
    WriteRegStr SHCTX "Software\MDViewer\Capabilities" "ApplicationIcon" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr SHCTX "Software\MDViewer\Capabilities\FileAssociations" ".md" "MDViewer.md"
    WriteRegStr SHCTX "Software\MDViewer\Capabilities\FileAssociations" ".markdown" "MDViewer.md"
    WriteRegStr SHCTX "Software\RegisteredApplications" "MDViewer" "Software\MDViewer\Capabilities"
  ${EndIf}
  ${If} $CtxState == 1
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen" "" "用 MD 查看器打开"
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen" "Icon" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen" "" "用 MD 查看器打开"
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen" "Icon" '"$INSTDIR\mdviewer.ico",0'
    WriteRegStr SHCTX "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!endif

!macro customUnInstall
  DeleteRegKey SHCTX "Software\Classes\MDViewer.md"
  DeleteRegValue SHCTX "Software\Classes\.md\OpenWithProgids" "MDViewer.md"
  DeleteRegValue SHCTX "Software\Classes\.markdown\OpenWithProgids" "MDViewer.md"
  ReadRegStr $0 SHCTX "Software\Classes\.md" ""
  ${If} $0 == "MDViewer.md"
    DeleteRegValue SHCTX "Software\Classes\.md" ""
  ${EndIf}
  ReadRegStr $0 SHCTX "Software\Classes\.markdown" ""
  ${If} $0 == "MDViewer.md"
    DeleteRegValue SHCTX "Software\Classes\.markdown" ""
  ${EndIf}
  DeleteRegKey SHCTX "Software\MDViewer"
  DeleteRegValue SHCTX "Software\RegisteredApplications" "MDViewer"
  DeleteRegKey SHCTX "Software\Classes\SystemFileAssociations\.md\shell\MDViewerOpen"
  DeleteRegKey SHCTX "Software\Classes\SystemFileAssociations\.markdown\shell\MDViewerOpen"
!macroend

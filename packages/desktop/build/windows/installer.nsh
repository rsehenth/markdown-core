; -*- coding: utf-8 -*-
; Markdown Core NSIS file-association page and registration hooks.
; Windows remembers an "Open with" choice as a UserChoice naming a ProgId,
; so these ProgIds must remain stable across reinstalls and updates.
; This script NEVER writes to Explorer\FileExts\*\UserChoice and never forces
; default applications — it registers Markdown Core as an available handler and
; publishes Capabilities so Windows 10/11 Default Apps lists selected formats.

!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!define MT_PROGID_MD "MarkdownCore.Document"
!define MT_PROGID_TEXT "MarkdownCore.PlainText"
!define MT_PROGID_CONFIG "MarkdownCore.Config"
!define MT_APP_NAME "Markdown Core"
!define MT_CAPABILITIES_KEY "Software\MarkdownCore\Capabilities"
!define MT_REGISTERED_APPS_KEY "Software\RegisteredApplications"
!define MT_APP_CLASSES_KEY "Software\Classes\Applications\MarkdownCore.exe"

!macro mtLocalizedText OUTPUT EN PT
  ${If} $LANGUAGE == ${LANG_PORTUGUESEBR}
    StrCpy ${OUTPUT} "${PT}"
  ${Else}
    StrCpy ${OUTPUT} "${EN}"
  ${EndIf}
!macroend

!ifndef BUILD_UNINSTALLER

; Checkbox HWND handles and persisted selection flags (default: .md only).
Var AssocDialog
Var ChkMd
Var ChkMarkdown
Var ChkMdown
Var ChkMkd
Var ChkMkdn
Var ChkTxt
Var ChkText
Var ChkLog
Var ChkIni
Var ChkCfg
Var ChkConf

Var SelMd
Var SelMarkdown
Var SelMdown
Var SelMkd
Var SelMkdn
Var SelTxt
Var SelText
Var SelLog
Var SelIni
Var SelCfg
Var SelConf
Var ConfiguredExts

!macro customInit
  StrCpy $SelMd "1"
  StrCpy $SelMarkdown "0"
  StrCpy $SelMdown "0"
  StrCpy $SelMkd "0"
  StrCpy $SelMkdn "0"
  StrCpy $SelTxt "0"
  StrCpy $SelText "0"
  StrCpy $SelLog "0"
  StrCpy $SelIni "0"
  StrCpy $SelCfg "0"
  StrCpy $SelConf "0"
!macroend

Function AssocSelectAll
  ${NSD_Check} $ChkMd
  ${NSD_Check} $ChkMarkdown
  ${NSD_Check} $ChkMdown
  ${NSD_Check} $ChkMkd
  ${NSD_Check} $ChkMkdn
  ${NSD_Check} $ChkTxt
  ${NSD_Check} $ChkText
  ${NSD_Check} $ChkLog
  ${NSD_Check} $ChkIni
  ${NSD_Check} $ChkCfg
  ${NSD_Check} $ChkConf
FunctionEnd

Function AssocDeselectAll
  ${NSD_Uncheck} $ChkMd
  ${NSD_Uncheck} $ChkMarkdown
  ${NSD_Uncheck} $ChkMdown
  ${NSD_Uncheck} $ChkMkd
  ${NSD_Uncheck} $ChkMkdn
  ${NSD_Uncheck} $ChkTxt
  ${NSD_Uncheck} $ChkText
  ${NSD_Uncheck} $ChkLog
  ${NSD_Uncheck} $ChkIni
  ${NSD_Uncheck} $ChkCfg
  ${NSD_Uncheck} $ChkConf
FunctionEnd

!macro mtAssociationPage
Function FileAssocPage
  ${If} ${isUpdated}
    Abort
  ${EndIf}
  nsDialogs::Create 1018
  Pop $AssocDialog
  ${If} $AssocDialog == error
    Abort
  ${EndIf}

  !insertmacro mtLocalizedText $0 "Choose file types to register with Markdown Core. Windows keeps your current default apps." "Escolha os tipos de arquivo para registrar no Markdown Core. O Windows mantém seus aplicativos padrão."
  ${NSD_CreateLabel} 0u 0u 100% 24u "$0"
  Pop $0

  ; Markdown extensions (.md is primary and preselected by default)
  ${NSD_CreateCheckbox} 4u 26u 145u 12u ".md"
  Pop $ChkMd
  ${If} $SelMd == "1"
    ${NSD_Check} $ChkMd
  ${EndIf}

  ${NSD_CreateCheckbox} 4u 41u 145u 12u ".markdown"
  Pop $ChkMarkdown
  ${If} $SelMarkdown == "1"
    ${NSD_Check} $ChkMarkdown
  ${EndIf}

  ${NSD_CreateCheckbox} 4u 56u 145u 12u ".mdown"
  Pop $ChkMdown
  ${If} $SelMdown == "1"
    ${NSD_Check} $ChkMdown
  ${EndIf}

  ${NSD_CreateCheckbox} 4u 71u 145u 12u ".mkd"
  Pop $ChkMkd
  ${If} $SelMkd == "1"
    ${NSD_Check} $ChkMkd
  ${EndIf}

  ${NSD_CreateCheckbox} 4u 86u 145u 12u ".mkdn"
  Pop $ChkMkdn
  ${If} $SelMkdn == "1"
    ${NSD_Check} $ChkMkdn
  ${EndIf}

  ; Plain-text and configuration extensions (optional, unselected by default)
  ${NSD_CreateCheckbox} 158u 26u 140u 12u ".txt"
  Pop $ChkTxt
  ${If} $SelTxt == "1"
    ${NSD_Check} $ChkTxt
  ${EndIf}

  ${NSD_CreateCheckbox} 158u 41u 140u 12u ".text"
  Pop $ChkText
  ${If} $SelText == "1"
    ${NSD_Check} $ChkText
  ${EndIf}

  ${NSD_CreateCheckbox} 158u 56u 140u 12u ".log"
  Pop $ChkLog
  ${If} $SelLog == "1"
    ${NSD_Check} $ChkLog
  ${EndIf}

  ${NSD_CreateCheckbox} 158u 71u 140u 12u ".ini"
  Pop $ChkIni
  ${If} $SelIni == "1"
    ${NSD_Check} $ChkIni
  ${EndIf}

  ${NSD_CreateCheckbox} 158u 86u 140u 12u ".cfg"
  Pop $ChkCfg
  ${If} $SelCfg == "1"
    ${NSD_Check} $ChkCfg
  ${EndIf}

  ${NSD_CreateCheckbox} 158u 101u 140u 12u ".conf"
  Pop $ChkConf
  ${If} $SelConf == "1"
    ${NSD_Check} $ChkConf
  ${EndIf}

  !insertmacro mtLocalizedText $0 "Select All" "Selecionar tudo"
  ${NSD_CreateButton} 4u 120u 72u 14u "$0"
  Pop $0
  ${NSD_OnClick} $0 AssocSelectAll

  !insertmacro mtLocalizedText $0 "Deselect All" "Desmarcar tudo"
  ${NSD_CreateButton} 82u 120u 72u 14u "$0"
  Pop $0
  ${NSD_OnClick} $0 AssocDeselectAll

  nsDialogs::Show
FunctionEnd
!macroend

!macro customHeader
  ; The assisted installer uses this page after builder registers its plug-ins and languages.
  !insertmacro mtAssociationPage
!macroend

Function FileAssocPageLeave
  ${NSD_GetState} $ChkMd $SelMd
  ${NSD_GetState} $ChkMarkdown $SelMarkdown
  ${NSD_GetState} $ChkMdown $SelMdown
  ${NSD_GetState} $ChkMkd $SelMkd
  ${NSD_GetState} $ChkMkdn $SelMkdn
  ${NSD_GetState} $ChkTxt $SelTxt
  ${NSD_GetState} $ChkText $SelText
  ${NSD_GetState} $ChkLog $SelLog
  ${NSD_GetState} $ChkIni $SelIni
  ${NSD_GetState} $ChkCfg $SelCfg
  ${NSD_GetState} $ChkConf $SelConf
FunctionEnd

!macro customPageAfterChangeDir
  Page custom FileAssocPage FileAssocPageLeave
!macroend

!endif

!macro mtRegisterHandler EXT PROGID
  WriteRegNone SHELL_CONTEXT "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}"
  WriteRegStr SHELL_CONTEXT "${MT_CAPABILITIES_KEY}\FileAssociations" "${EXT}" "${PROGID}"
  WriteRegStr SHELL_CONTEXT "${MT_APP_CLASSES_KEY}\SupportedTypes" "${EXT}" ""
!macroend

; The extension key also carries OpenWithProgids entries of other editors, so
; only Markdown Core's own values are removed.
!macro mtUnregisterHandler EXT PROGID
  DeleteRegValue SHELL_CONTEXT "Software\Classes\${EXT}\OpenWithProgids" "${PROGID}"
  DeleteRegValue SHELL_CONTEXT "${MT_CAPABILITIES_KEY}\FileAssociations" "${EXT}"
  DeleteRegValue SHELL_CONTEXT "${MT_APP_CLASSES_KEY}\SupportedTypes" "${EXT}"
  Push $0
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\${EXT}" ""
  ${If} $0 == "${PROGID}"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\${EXT}" ""
  ${EndIf}
  Pop $0
!macroend

!macro mtWriteProgId PROGID DESC ICON
  WriteRegStr SHELL_CONTEXT "Software\Classes\${PROGID}" "" "${DESC}"
  WriteRegExpandStr SHELL_CONTEXT "Software\Classes\${PROGID}\DefaultIcon" "" "${ICON}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${PROGID}\shell\open\command" \
    "" '"$INSTDIR\MarkdownCore.exe" "%1"'
!macroend

!macro customInstall
  ; Always write stable ProgId metadata for updates and Windows Default Apps.
  !insertmacro mtWriteProgId "${MT_PROGID_MD}" "Markdown Core Markdown Document" "$INSTDIR\resources\icons\md.ico,0"
  !insertmacro mtWriteProgId "${MT_PROGID_TEXT}" "Markdown Core Plain Text Document" "$INSTDIR\resources\icons\md.ico,0"
  !insertmacro mtWriteProgId "${MT_PROGID_CONFIG}" "Markdown Core Configuration File" "$INSTDIR\resources\icons\md.ico,0"

  WriteRegStr SHELL_CONTEXT "${MT_APP_CLASSES_KEY}" "FriendlyAppName" "${MT_APP_NAME}"
  WriteRegStr SHELL_CONTEXT "${MT_APP_CLASSES_KEY}\shell\open\command" \
    "" '"$INSTDIR\MarkdownCore.exe" "%1"'

  WriteRegStr SHELL_CONTEXT "${MT_CAPABILITIES_KEY}" "ApplicationName" "${MT_APP_NAME}"
  WriteRegStr SHELL_CONTEXT "${MT_CAPABILITIES_KEY}" "ApplicationDescription" \
    "Markdown, plain text and configuration document editor"
  WriteRegStr SHELL_CONTEXT "${MT_REGISTERED_APPS_KEY}" "${MT_APP_NAME}" "${MT_CAPABILITIES_KEY}"

  ; An upgrade keeps the existing extension selection, including an empty selection.
  ${If} ${isUpdated}
    Goto mtAssociationNotify
  ${EndIf}
  ; Register only the extensions selected by the user (silent installs use defaults: .md only).
  StrCpy $ConfiguredExts ""
  ${If} $SelMd == "1"
    !insertmacro mtRegisterHandler ".md" "${MT_PROGID_MD}"
    StrCpy $ConfiguredExts "md"
  ${EndIf}
  ${If} $SelMarkdown == "1"
    !insertmacro mtRegisterHandler ".markdown" "${MT_PROGID_MD}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "markdown"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,markdown"
    ${EndIf}
  ${EndIf}
  ${If} $SelMdown == "1"
    !insertmacro mtRegisterHandler ".mdown" "${MT_PROGID_MD}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "mdown"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,mdown"
    ${EndIf}
  ${EndIf}
  ${If} $SelMkd == "1"
    !insertmacro mtRegisterHandler ".mkd" "${MT_PROGID_MD}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "mkd"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,mkd"
    ${EndIf}
  ${EndIf}
  ${If} $SelMkdn == "1"
    !insertmacro mtRegisterHandler ".mkdn" "${MT_PROGID_MD}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "mkdn"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,mkdn"
    ${EndIf}
  ${EndIf}
  ${If} $SelTxt == "1"
    !insertmacro mtRegisterHandler ".txt" "${MT_PROGID_TEXT}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "txt"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,txt"
    ${EndIf}
  ${EndIf}
  ${If} $SelText == "1"
    !insertmacro mtRegisterHandler ".text" "${MT_PROGID_TEXT}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "text"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,text"
    ${EndIf}
  ${EndIf}
  ${If} $SelLog == "1"
    !insertmacro mtRegisterHandler ".log" "${MT_PROGID_TEXT}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "log"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,log"
    ${EndIf}
  ${EndIf}
  ${If} $SelIni == "1"
    !insertmacro mtRegisterHandler ".ini" "${MT_PROGID_CONFIG}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "ini"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,ini"
    ${EndIf}
  ${EndIf}
  ${If} $SelCfg == "1"
    !insertmacro mtRegisterHandler ".cfg" "${MT_PROGID_CONFIG}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "cfg"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,cfg"
    ${EndIf}
  ${EndIf}
  ${If} $SelConf == "1"
    !insertmacro mtRegisterHandler ".conf" "${MT_PROGID_CONFIG}"
    ${If} $ConfiguredExts == ""
      StrCpy $ConfiguredExts "conf"
    ${Else}
      StrCpy $ConfiguredExts "$ConfiguredExts,conf"
    ${EndIf}
  ${EndIf}
  WriteRegStr SHELL_CONTEXT "${MT_CAPABILITIES_KEY}" "ConfiguredExtensions" "$ConfiguredExts"

  mtAssociationNotify:
  ; Explorer caches file-type handlers until notified.
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'

  ; Last step, so the marker exists only after the files and registrations are in place.
  ; The archive and portable launcher do not install it. A new id per run lets the app
  ; tell a reinstall of the same version from an ordinary start.
  System::Call 'ole32::CoCreateGuid(g .r1)'
  ClearErrors
  FileOpen $0 "$INSTDIR\resources\markdown-core-nsis" w
  IfErrors mtNsisMarkerDone
  FileWrite $0 "$1"
  FileClose $0
  mtNsisMarkerDone:
!macroend

!macro customUnInstall
  ; An update runs the old uninstaller right before the new version registers again.
  ${ifNot} ${isUpdated}
    !insertmacro mtUnregisterHandler ".md" "${MT_PROGID_MD}"
    !insertmacro mtUnregisterHandler ".markdown" "${MT_PROGID_MD}"
    !insertmacro mtUnregisterHandler ".mdown" "${MT_PROGID_MD}"
    !insertmacro mtUnregisterHandler ".mkd" "${MT_PROGID_MD}"
    !insertmacro mtUnregisterHandler ".mkdn" "${MT_PROGID_MD}"
    !insertmacro mtUnregisterHandler ".txt" "${MT_PROGID_TEXT}"
    !insertmacro mtUnregisterHandler ".text" "${MT_PROGID_TEXT}"
    !insertmacro mtUnregisterHandler ".log" "${MT_PROGID_TEXT}"
    !insertmacro mtUnregisterHandler ".ini" "${MT_PROGID_CONFIG}"
    !insertmacro mtUnregisterHandler ".cfg" "${MT_PROGID_CONFIG}"
    !insertmacro mtUnregisterHandler ".conf" "${MT_PROGID_CONFIG}"

    DeleteRegKey SHELL_CONTEXT "Software\Classes\${MT_PROGID_MD}"
    DeleteRegKey SHELL_CONTEXT "Software\Classes\${MT_PROGID_TEXT}"
    DeleteRegKey SHELL_CONTEXT "Software\Classes\${MT_PROGID_CONFIG}"
    DeleteRegKey SHELL_CONTEXT "${MT_APP_CLASSES_KEY}"
    DeleteRegValue SHELL_CONTEXT "${MT_REGISTERED_APPS_KEY}" "${MT_APP_NAME}"
    DeleteRegKey SHELL_CONTEXT "${MT_CAPABILITIES_KEY}"
    System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
    !insertmacro mtLocalizedText $0 "Delete Markdown Core user settings?" "Excluir as configurações do Markdown Core?"
    MessageBox MB_YESNO|MB_DEFBUTTON2 "$0" /SD IDNO IDNO SkipRemoval
      SetShellVarContext current
      RMDir /r "$APPDATA\Markdown Core"
    SkipRemoval:
  ${endIf}
!macroend

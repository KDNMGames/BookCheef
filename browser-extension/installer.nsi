Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!define APP_NAME "Litosfera Bridge"
!define APP_VERSION "0.2.1"
!define APP_PUBLISHER "BookCheef"
!define APP_DIR "$LOCALAPPDATA\LitosferaBridge"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "../public/LitosferaBridge-Setup.exe"
InstallDir "${APP_DIR}"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_TITLE "Litosfera Bridge установлен"
!define MUI_FINISHPAGE_TEXT "Файлы расширения сохранены в:\r\n$LOCALAPPDATA\LitosferaBridge\r\n\r\nНажми «Открыть страницу расширений», чтобы загрузить расширение в Яндекс Браузер."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Открыть страницу расширений Яндекс Браузера"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenExtensionsPage

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Russian"

Function OpenExtensionsPage
  ; Find the actual Yandex Browser executable. Never pass browser:// to
  ; Windows ShellExecute directly: Windows may open the Microsoft Store.
  StrCpy $0 ""

  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\browser.exe" ""
  ${If} $0 != ""
    ${IfNot} ${FileExists} "$0"
      StrCpy $0 ""
    ${EndIf}
  ${EndIf}

  ${If} $0 == ""
    ReadRegStr $0 HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\browser.exe" ""
    ${If} $0 != ""
      ${IfNot} ${FileExists} "$0"
        StrCpy $0 ""
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ${If} $0 == ""
    StrCpy $0 "$LOCALAPPDATA\Yandex\YandexBrowser\Application\browser.exe"
    ${IfNot} ${FileExists} "$0"
      StrCpy $0 ""
    ${EndIf}
  ${EndIf}

  ${If} $0 == ""
    StrCpy $0 "$PROGRAMFILES\Yandex\YandexBrowser\Application\browser.exe"
    ${IfNot} ${FileExists} "$0"
      StrCpy $0 ""
    ${EndIf}
  ${EndIf}

  ${If} $0 == ""
    ${If} ${RunningX64}
      StrCpy $0 "$PROGRAMFILES64\Yandex\YandexBrowser\Application\browser.exe"
      ${IfNot} ${FileExists} "$0"
        StrCpy $0 ""
      ${EndIf}
    ${EndIf}
  ${EndIf}

  ${If} $0 != ""
    Exec '"$0" "browser://extensions/"'
  ${Else}
    MessageBox MB_ICONINFORMATION|MB_OK "Яндекс Браузер не найден автоматически.\r\n\r\nОткрой Яндекс Браузер вручную и вставь в адресную строку:\r\nbrowser://extensions/\r\n\r\nЗатем включи «Режим разработчика» и нажми «Загрузить распакованное расширение». Выбери папку:\r\n$INSTDIR"
  ${EndIf}
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  File "manifest.json"
  File "background.js"
  File "content.js"
  File "popup.html"
  File "popup.css"
  File "popup.js"
  File "README.md"
  CreateDirectory "$SMPROGRAMS\Litosfera Bridge"
  CreateShortcut "$SMPROGRAMS\Litosfera Bridge\Папка расширения.lnk" "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Litosfera Bridge\Удалить Litosfera Bridge.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  RMDir "$SMPROGRAMS\Litosfera Bridge"
SectionEnd

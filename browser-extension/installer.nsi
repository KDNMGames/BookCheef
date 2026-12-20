Unicode true
!include "MUI2.nsh"
!define APP_NAME "Litosfera Bridge"
!define APP_VERSION "0.2.0"
!define APP_PUBLISHER "BookCheef"
!define APP_DIR "$LOCALAPPDATA\\LitosferaBridge"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "../public/LitosferaBridge-Setup.exe"
InstallDir "${APP_DIR}"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_TITLE "Litosfera Bridge установлен"
!define MUI_FINISHPAGE_TEXT "Файлы расширения сохранены в:\r\n$LOCALAPPDATA\\LitosferaBridge\r\n\r\nОткроется страница расширений браузера. Включи режим разработчика и нажми «Загрузить распакованное расширение», затем выбери эту папку."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Открыть страницу расширений браузера"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenExtensionsPage

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Russian"

Function OpenExtensionsPage
  ExecShell "open" "browser://extensions/"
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
  CreateDirectory "$SMPROGRAMS\\Litosfera Bridge"
  CreateShortcut "$SMPROGRAMS\\Litosfera Bridge\\Папка расширения.lnk" "$INSTDIR"
  WriteUninstaller "$INSTDIR\\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\\Litosfera Bridge\\Удалить Litosfera Bridge.lnk" "$INSTDIR\\Uninstall.exe"
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  RMDir "$SMPROGRAMS\\Litosfera Bridge"
SectionEnd

Unicode true
!include "MUI2.nsh"
!define APP_NAME "Litosfera Bridge"
!define APP_VERSION "0.2.3"
!define APP_PUBLISHER "BookCheef"
!define APP_DIR "$LOCALAPPDATA\LitosferaBridge"

Name "\${APP_NAME} \${APP_VERSION}"
OutFile "../public/LitosferaBridge-Setup-0.2.3.exe"
InstallDir "\${APP_DIR}"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_TITLE "Litosfera Bridge установлен"
!define MUI_FINISHPAGE_TEXT "Файлы расширения сохранены в:$\r$\n$LOCALAPPDATA\LitosferaBridge$\r$\n$\r$\nПосле нажатия «Готово» установщик запустит PowerShell-скрипт, который найдёт Яндекс Браузер и откроет страницу расширений. Microsoft Store не используется."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Открыть страницу расширений Яндекс Браузера"
!define MUI_FINISHPAGE_RUN_FUNCTION OpenExtensionsPage

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Russian"

Function OpenExtensionsPage
  Exec '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$INSTDIR\Open-Yandex-Extensions.ps1"'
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
  File "Open-Yandex-Extensions.ps1"
  CreateDirectory "$SMPROGRAMS\Litosfera Bridge"
  CreateShortcut "$SMPROGRAMS\Litosfera Bridge\Папка расширения.lnk" "$INSTDIR"
  CreateShortcut "$SMPROGRAMS\Litosfera Bridge\Открыть расширения Яндекс Браузера.lnk" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" '-NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\Open-Yandex-Extensions.ps1"'
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Litosfera Bridge\Удалить Litosfera Bridge.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  RMDir "$SMPROGRAMS\Litosfera Bridge"
SectionEnd

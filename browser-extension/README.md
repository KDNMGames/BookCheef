# Litosfera Bridge (Chrome / Яндекс Браузер)

Расширение Manifest V3 для передачи выделенного текста и изображений из ChatGPT в BookCheef через MCP OAuth.

## Установка через Windows Setup

1. Скачай и запусти `LitosferaBridge-Setup.exe`.
2. Установщик скопирует файлы в `%LOCALAPPDATA%\\LitosferaBridge` и откроет страницу расширений браузера.
3. Включи «Режим разработчика».
4. Нажми «Загрузить распакованное расширение» и выбери папку `%LOCALAPPDATA%\\LitosferaBridge`.
5. Открой ChatGPT и нажми значок Litosfera Bridge.
6. Нажми «Подключить BookCheef». Используется OAuth Authorization Code + PKCE.

Примечание: браузеры Chromium не разрешают обычному стороннему EXE незаметно включать расширения. Поэтому после запуска установщика нужно один раз подтвердить загрузку распакованного расширения в браузере.

## Обновление через PowerShell

Если расширение установлено в стандартную папку `%LOCALAPPDATA%\LitosferaBridge`, открой PowerShell и выполни команду ниже. Она скачает архив актуальной ветки `main` из GitHub и заменит файлы расширения. После этого на странице `browser://extensions/` нажми значок «Обновить» (↻) на карточке Litosfera Bridge.

```powershell
$ErrorActionPreference='Stop'; $zip=Join-Path $env:TEMP 'LitosferaBridge-main.zip'; $tmp=Join-Path $env:TEMP ('LitosferaBridge-'+[guid]::NewGuid().ToString('N')); $dest=Join-Path $env:LOCALAPPDATA 'LitosferaBridge'; try { Invoke-WebRequest -Uri 'https://github.com/KDNMGames/BookCheef/archive/refs/heads/main.zip' -OutFile $zip; Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force; $src=Join-Path $tmp 'BookCheef-main\browser-extension'; if (!(Test-Path (Join-Path $src 'manifest.json'))) { throw 'Не найдена папка browser-extension в архиве GitHub.' }; New-Item -ItemType Directory -Force -Path $dest | Out-Null; Copy-Item -Path (Join-Path $src '*') -Destination $dest -Recurse -Force; Write-Host 'Litosfera Bridge обновлён. Теперь нажми «Обновить» (значок ↻) на карточке расширения.' -ForegroundColor Green; Start-Process 'browser://extensions/' } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $zip -Force -ErrorAction SilentlyContinue }
```

Команда не меняет настройки безопасности браузера и не требует прав администратора. Если расширение загружено из другой папки, сначала перенеси его в `%LOCALAPPDATA%\LitosferaBridge` или измени переменную `$dest` в команде.

## Передача материалов

- Выдели текст ответа ChatGPT и нажми правой кнопкой → «Передать выделенный текст…». Горячая клавиша: Alt+Shift+L.
- Нажми правой кнопкой по изображению ChatGPT → «Передать изображение…».
- В окне расширения выбери доступный MCP-инструмент, проверь JSON аргументов и вызови его.
- Локальное изображение можно выбрать вручную. PNG/JPEG/WebP/GIF до 6 МБ.

## Исправления версии 0.1.1

- Исправлена обработка OAuth PKCE и Base64URL.
- Исправлено чтение изображений в фоновом service worker без FileReader.
- Ошибки фонового процесса и подключения теперь показываются в окне расширения.
- Исправлена обработка ответов MCP/SSE.

## Ограничения первой версии

- Расширение показывает реальные инструменты и схемы сервера; оно не придумывает недоступные действия.
- Base64 автоматически подставляется только если схема инструмента содержит соответствующее поле.
- Публикация может происходить сразу при вызове инструмента публикации. Проверяй аргументы и права до отправки.
- В расширении нет Supabase service-role ключей. OAuth-токены хранятся в chrome.storage.local.

## Протокол

OAuth 2.0 Authorization Code + PKCE и MCP Streamable HTTP: initialize, tools/list, tools/call.

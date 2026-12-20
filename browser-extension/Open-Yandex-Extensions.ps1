$ErrorActionPreference = 'SilentlyContinue'
$candidates = @()
$keys = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\browser.exe',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\browser.exe',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\browser.exe'
)
foreach ($key in $keys) {
  $item = Get-Item -LiteralPath $key -ErrorAction SilentlyContinue
  if ($item) {
    $value = $item.GetValue('')
    if ($value) { $candidates += [Environment]::ExpandEnvironmentVariables([string]$value) }
  }
}
$candidates += @(
  "$env:LOCALAPPDATA\Yandex\YandexBrowser\Application\browser.exe",
  "$env:ProgramFiles\Yandex\YandexBrowser\Application\browser.exe",
  "\${env:ProgramFiles(x86)}\Yandex\YandexBrowser\Application\browser.exe"
)
$running = Get-Process -Name browser -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -and $_.Path -match '\\Yandex\\YandexBrowser\\' } |
  Select-Object -First 1 -ExpandProperty Path
if ($running) { $candidates = @($running) + $candidates }
$browser = $candidates |
  Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } |
  Select-Object -First 1
if ($browser) {
  Start-Process -FilePath $browser -ArgumentList @('--new-window', 'browser://extensions/')
} else {
  Add-Type -AssemblyName System.Windows.Forms
  $message = 'Яндекс Браузер не найден. Открой его вручную и введи в адресную строку browser://extensions/' + [Environment]::NewLine + [Environment]::NewLine + 'Папка расширения: ' + $PSScriptRoot
  [System.Windows.Forms.MessageBox]::Show($message, 'Litosfera Bridge') | Out-Null
}

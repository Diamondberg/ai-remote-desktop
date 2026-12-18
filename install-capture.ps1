param([Parameter(Mandatory)][string]$FFmpegPath)
$ErrorActionPreference = 'Stop'

$root = Join-Path $env:LOCALAPPDATA 'RaiderScreenStream'
New-Item -ItemType Directory -Path $root -Force | Out-Null
foreach ($name in 'screen-stream.vbs','screen-stream.ps1') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $root
}
Copy-Item -LiteralPath $FFmpegPath -Destination (Join-Path $root 'ffmpeg.exe')

$wscript = Join-Path $env:WINDIR 'System32\wscript.exe'
$capture = Join-Path $root 'screen-stream.vbs'
$action = New-ScheduledTaskAction -Execute $wscript -Argument ('//B //NoLogo "' + $capture + '"')
$account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'RaiderScreenStream' -Action $action -Principal $principal -Settings $settings -Force

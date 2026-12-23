$ErrorActionPreference='Stop'
$source=Join-Path $PSScriptRoot 'app'
$target=Join-Path $env:LOCALAPPDATA 'Programs\EmburnMES3'
if(!(Test-Path (Join-Path $source 'Emburn.MES.Desktop.exe'))){throw 'Brak plików aplikacji.'}
if(Get-Process 'Emburn.MES.Desktop' -ErrorAction SilentlyContinue){throw 'Zamknij aplikację przed instalacją.'}
New-Item -ItemType Directory -Path $target -Force | Out-Null
Copy-Item -Path (Join-Path $source '*') -Destination $target -Recurse -Force
$shell=New-Object -ComObject WScript.Shell
$shortcut=$shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Emburn MES 3.0.lnk'))
$shortcut.TargetPath=Join-Path $target 'Emburn.MES.Desktop.exe'
$shortcut.WorkingDirectory=$target
$shortcut.IconLocation=(Join-Path $target 'emburn.ico')
$shortcut.Save()
Start-Process -FilePath $shortcut.TargetPath

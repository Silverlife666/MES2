param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$Target,[Parameter(Mandatory)][int]$ProcessIdToWait)
$ErrorActionPreference='Stop'
$expected=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Programs\EmburnMES3')).TrimEnd('\')
$targetPath=[IO.Path]::GetFullPath($Target).TrimEnd('\')
if($targetPath -ne $expected){throw 'Nieprawidłowy katalog instalacji.'}
$backup=Join-Path (Split-Path $Source -Parent) 'rollback'
$changed=New-Object 'System.Collections.Generic.List[string]'
try {
 Wait-Process -Id $ProcessIdToWait -Timeout 90 -ErrorAction SilentlyContinue
 New-Item -ItemType Directory -Path $backup -Force | Out-Null
 foreach($file in Get-ChildItem -LiteralPath $Source -Recurse -File) {
  $relative=$file.FullName.Substring($Source.TrimEnd('\').Length+1)
  $destination=Join-Path $targetPath $relative
  $saved=Join-Path $backup $relative
  if(Test-Path -LiteralPath $destination) {
   New-Item -ItemType Directory -Path (Split-Path $saved -Parent) -Force | Out-Null
   Copy-Item -LiteralPath $destination -Destination $saved -Force
  }
  $changed.Add($relative)
  New-Item -ItemType Directory -Path (Split-Path $destination -Parent) -Force | Out-Null
  Copy-Item -LiteralPath $file.FullName -Destination $destination -Force
 }
 Start-Process -FilePath (Join-Path $targetPath 'Emburn.MES.Desktop.exe')
} catch {
 foreach($relative in $changed) {
  $saved=Join-Path $backup $relative
  $destination=Join-Path $targetPath $relative
  if(Test-Path -LiteralPath $saved){Copy-Item -LiteralPath $saved -Destination $destination -Force}
  elseif(Test-Path -LiteralPath $destination){Remove-Item -LiteralPath $destination -Force}
 }
 $_ | Out-File (Join-Path (Split-Path $Source -Parent) 'update-error.txt')
 Start-Process -FilePath (Join-Path $targetPath 'Emburn.MES.Desktop.exe') -ErrorAction SilentlyContinue
}

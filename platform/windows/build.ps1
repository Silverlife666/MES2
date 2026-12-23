$ErrorActionPreference = 'Stop'
$compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$output = Join-Path $PSScriptRoot 'dist'
New-Item -ItemType Directory -Force $output | Out-Null
$app = Join-Path $output 'Emburn-MES2.exe'
& $compiler /nologo /target:winexe /reference:System.Windows.Forms.dll "/out:$app" (Join-Path $PSScriptRoot 'MES2.cs')
if ($LASTEXITCODE -ne 0) { throw 'Application compilation failed' }
$setup = Join-Path $output 'Emburn-MES2-Setup.exe'
& $compiler /nologo /target:winexe /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll "/resource:$app,MES2.exe" "/out:$setup" (Join-Path $PSScriptRoot 'Setup.cs')
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed' }

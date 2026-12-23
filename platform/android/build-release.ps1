$ErrorActionPreference = 'Stop'
if (-not $env:MES_KEYSTORE -or -not $env:MES_KEY_PASSWORD) { throw 'Ustaw MES_KEYSTORE i MES_KEY_PASSWORD w bezpiecznej sesji.' }
Push-Location $PSScriptRoot
try {
    & .\gradlew.bat assembleRelease --no-daemon
    if ($LASTEXITCODE -ne 0) { throw 'Kompilacja Androida nie powiodła się.' }
} finally { Pop-Location }

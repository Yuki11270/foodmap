param([switch]$SkipInstall)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot

Push-Location (Join-Path $projectRoot 'foodmap-web')
try {
    if (-not $SkipInstall) {
        & npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
    }
    & npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Frontend checks failed.' }
} finally { Pop-Location }

Push-Location (Join-Path $projectRoot 'foodmap-server')
try {
    & mvn.cmd -B '-Dsurefire.useFile=false' clean verify
    if ($LASTEXITCODE -ne 0) { throw 'Backend verification failed.' }
} finally { Pop-Location }

& (Join-Path $projectRoot 'evaluation/run.ps1') -SkipCompile
Write-Host 'FoodMap frontend checks, backend tests, runnable JAR and recommendation evaluation passed.'

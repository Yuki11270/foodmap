param(
  [string]$OutputDirectory = '',
  [switch]$SkipCompile
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$server = Join-Path $projectRoot 'foodmap-server'
if (-not $OutputDirectory) { $OutputDirectory = Join-Path $PSScriptRoot 'reports' }
Push-Location $server
try {
  if (-not $SkipCompile) {
    & mvn -q -DskipTests compile
    if ($LASTEXITCODE -ne 0) { throw 'Maven compilation failed' }
  }
  $classpathFile = Join-Path $server 'target/evaluation-classpath.txt'
  & mvn -q dependency:build-classpath "-Dmdep.outputFile=$classpathFile"
  if ($LASTEXITCODE -ne 0) { throw 'Dependency classpath resolution failed' }
  $classpath = (Join-Path $server 'target/classes') + [IO.Path]::PathSeparator + (Get-Content -LiteralPath $classpathFile -Raw).Trim()
  & java '-Dfile.encoding=UTF-8' -cp $classpath com.foodmap.recommendation.RecommendationEvaluation (Join-Path $server 'src/main/resources/seed.json') $OutputDirectory
  if ($LASTEXITCODE -ne 0) { throw 'Recommendation evaluation failed' }
} finally { Pop-Location }

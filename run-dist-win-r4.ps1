$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$desktopRoot = 'c:\Users\river\Downloads\Glitch-Player-Standalone-Ver.3\Glitch-Player-Standalone-Ver.3.3.0\desktop'
Set-Location $desktopRoot

$npmCmd = 'C:\Program Files\nodejs\npm.cmd'
if (-not (Test-Path $npmCmd)) {
  $npmCmd = 'npm.cmd'
}

& $npmCmd run dist:win
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$distExe = Join-Path $desktopRoot 'dist\Glitch-Player-Final R-4.0.exe'
if (-not (Test-Path $distExe)) {
  throw "Build completed but exe missing at: $distExe"
}

$artifactDir = 'c:\Users\river\Downloads\Glitch-Player-Standalone-Ver.3\Artifacts-Final-R-4.0'
$rootExe = 'c:\Users\river\Downloads\Glitch-Player-Standalone-Ver.3\Glitch-Player-Final R-4.0.exe'
$artifactExe = Join-Path $artifactDir 'Glitch-Player-Final R-4.0.exe'

New-Item -ItemType Directory -Path $artifactDir -Force | Out-Null
Copy-Item -LiteralPath $distExe -Destination $artifactExe -Force
Copy-Item -LiteralPath $distExe -Destination $rootExe -Force

$release = @(
  '# Glitch Player Final R-4.0',
  '',
  '## Runtime',
  '- Rebuilt from reference UI HTML/CSS structure',
  '- Local MP3/MP4 playback engine',
  '- MP3 embedded artwork and sidecar image support',
  '- Playlist controls, seek, volume, mute, keyboard controls',
  '- Glitch overlay controls, preset save/load, AI warp toggle',
  '',
  '## Output',
  '- Glitch-Player-Final R-4.0.exe'
)
Set-Content -Path (Join-Path $artifactDir 'RELEASE-Glitch-Player-Final-R-4.0.md') -Value $release

Write-Host 'run-dist-win-r4 complete'

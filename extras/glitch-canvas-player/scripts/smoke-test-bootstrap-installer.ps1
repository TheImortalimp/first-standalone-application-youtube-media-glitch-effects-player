param(
    [string]$InstallerPath = "extras\\glitch-canvas-player\\dist\\glitch-canvas-bootstrap-installer+youtube-mp4-mp3-win64-r3.exe",
    [string]$OutputRoot = "$env:TEMP\\gc_smoke_install_r3"
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Get-Location).Path
if (-not [System.IO.Path]::IsPathRooted($InstallerPath)) {
    $InstallerPath = Join-Path $repoRoot $InstallerPath
}

if (-not (Test-Path $InstallerPath)) {
    throw "Installer not found: $InstallerPath"
}

if (Test-Path $OutputRoot) {
    Remove-Item $OutputRoot -Recurse -Force
}

& $InstallerPath -OutputRoot $OutputRoot

$requiredPaths = @(
    (Join-Path $OutputRoot 'AUTHORS.TXT'),
    (Join-Path $OutputRoot 'glitch-canvas-webui\\glitch-canvas-youtube.html'),
    (Join-Path $OutputRoot 'player-host\\Start-Player-WebView.ps1'),
    (Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.cmd')
)

foreach ($path in $requiredPaths) {
    if (-not (Test-Path $path)) {
        throw "Missing expected output: $path"
    }
}

Write-Host "Smoke test passed. Output root: $OutputRoot"
Write-Host "AUTHORS.TXT content:"
Get-Content (Join-Path $OutputRoot 'AUTHORS.TXT')

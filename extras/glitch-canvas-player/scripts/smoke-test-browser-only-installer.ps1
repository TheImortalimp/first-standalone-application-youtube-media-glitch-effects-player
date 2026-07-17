param(
    [string]$InstallerPath = 'extras\\glitch-canvas-player\\dist\\glitch-canvas-browser-only-installer-win64.exe',
    [string]$OutputRoot
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Get-Location).Path
if ([string]::IsNullOrWhiteSpace($OutputRoot)) {
    $OutputRoot = Join-Path $env:TEMP 'gc_smoke_browser_only'
}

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

for ($i = 0; $i -lt 40; $i++) {
    if (Test-Path (Join-Path $OutputRoot 'AUTHORS.TXT')) {
        break
    }
    Start-Sleep -Milliseconds 250
}

$requiredPaths = @(
    (Join-Path $OutputRoot 'AUTHORS.TXT'),
    (Join-Path $OutputRoot 'glitch-canvas-webui\\glitch-canvas-youtube.html'),
    (Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.cmd'),
    (Join-Path $OutputRoot 'vlc.exe'),
    (Join-Path $OutputRoot 'libvlc.dll')
)

foreach ($path in $requiredPaths) {
    if (-not (Test-Path $path)) {
        throw "Missing expected output: $path"
    }
}

$forbiddenPaths = @(
    (Join-Path $OutputRoot 'player-host'),
    (Join-Path $OutputRoot 'WebView2RuntimeInstaller.exe'),
    (Join-Path $OutputRoot 'Microsoft.Web.WebView2.Core.dll'),
    (Join-Path $OutputRoot 'Microsoft.Web.WebView2.WinForms.dll')
)

foreach ($path in $forbiddenPaths) {
    if (Test-Path $path) {
        throw "Unexpected WebView2 artifact present: $path"
    }
}

Write-Host "Browser-only smoke test passed. Output root: $OutputRoot"

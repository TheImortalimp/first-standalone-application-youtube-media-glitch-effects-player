param(
    [string]$VlcInstallRoot,
    [string]$VlcZipUrl = 'https://download.videolan.org/pub/videolan/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
    [string]$OutputExe = 'extras\\glitch-canvas-player\\dist\\glitch-canvas-browser-only-installer-win64.exe'
)

$ErrorActionPreference = 'Stop'

$repoRoot = (Get-Location).Path
$embeddedBuilder = Join-Path $repoRoot 'extras\\glitch-canvas-player\\scripts\\build-embedded-installer.ps1'
if (-not (Test-Path $embeddedBuilder)) {
    throw "Missing build script: $embeddedBuilder"
}

$args = @{
    VlcZipUrl = $VlcZipUrl
    OutputExe = $OutputExe
    NoPrompt = $true
}
if (-not [string]::IsNullOrWhiteSpace($VlcInstallRoot)) {
    $args.VlcInstallRoot = $VlcInstallRoot
}

Write-Host 'Building browser-only installer (no WebView2 runtime dependency)...'
& $embeddedBuilder @args

Write-Host "Browser-only installer generated: $OutputExe"

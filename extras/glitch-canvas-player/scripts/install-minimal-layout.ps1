param(
    [string]$VlcInstallRoot,

    [string]$OutputRoot = "$env:USERPROFILE\\Desktop\\glitch-canvas-vlc-minimal"
)

$ErrorActionPreference = 'Stop'
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}

if ([string]::IsNullOrWhiteSpace($OutputRoot)) {
    if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        $OutputRoot = Join-Path $env:LOCALAPPDATA 'glitch-canvas-vlc-minimal'
    } elseif (-not [string]::IsNullOrWhiteSpace($env:TEMP)) {
        $OutputRoot = Join-Path $env:TEMP 'glitch-canvas-vlc-minimal'
    } else {
        $OutputRoot = '.\\glitch-canvas-vlc-minimal'
    }
}

function Join-SafePath {
    param(
        [string]$Base,
        [string]$Child
    )

    if ([string]::IsNullOrWhiteSpace($Base) -or [string]::IsNullOrWhiteSpace($Child)) {
        return $null
    }

    return Join-Path $Base $Child
}

function Resolve-VlcInstallRoot {
    if ($VlcInstallRoot) {
        $explicitRoot = $VlcInstallRoot.Trim('"')
        $explicitExe = Join-SafePath $explicitRoot 'vlc.exe'
        if ($explicitExe -and (Test-Path $explicitExe)) {
            return $explicitRoot
        }
    }

    $envRootExe = Join-SafePath $env:VLC_INSTALL_ROOT 'vlc.exe'
    if ($env:VLC_INSTALL_ROOT -and $envRootExe -and (Test-Path $envRootExe)) {
        return $env:VLC_INSTALL_ROOT
    }

    $common = @(
        'C:\\Program Files\\VideoLAN\\VLC',
        'C:\\Program Files (x86)\\VideoLAN\\VLC'
    )
    foreach ($path in $common) {
        $candidateExe = Join-SafePath $path 'vlc.exe'
        if ($candidateExe -and (Test-Path $candidateExe)) {
            return $path
        }
    }

    $regPaths = @(
        'HKLM:\\SOFTWARE\\VideoLAN\\VLC',
        'HKLM:\\SOFTWARE\\WOW6432Node\\VideoLAN\\VLC'
    )
    foreach ($regPath in $regPaths) {
        if (Test-Path $regPath) {
            $installDir = (Get-ItemProperty -Path $regPath -ErrorAction SilentlyContinue).InstallDir
            $regExe = Join-SafePath $installDir 'vlc.exe'
            if ($installDir -and $regExe -and (Test-Path $regExe)) {
                return $installDir
            }
        }
    }

    $appPaths = @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\vlc.exe',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\vlc.exe',
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\vlc.exe'
    )
    foreach ($appPath in $appPaths) {
        if (Test-Path $appPath) {
            $exePath = (Get-ItemProperty -Path $appPath -ErrorAction SilentlyContinue).'(default)'
            if ($exePath -and (Test-Path $exePath)) {
                return (Split-Path -Parent $exePath)
            }
            $pathValue = (Get-ItemProperty -Path $appPath -ErrorAction SilentlyContinue).Path
            $pathValueExe = Join-SafePath $pathValue 'vlc.exe'
            if ($pathValue -and $pathValueExe -and (Test-Path $pathValueExe)) {
                return $pathValue
            }
        }
    }

    $uninstallRoots = @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    )
    foreach ($uninstallRoot in $uninstallRoots) {
        if (-not (Test-Path $uninstallRoot)) {
            continue
        }

        $entries = Get-ChildItem -Path $uninstallRoot -ErrorAction SilentlyContinue
        foreach ($entry in $entries) {
            $props = Get-ItemProperty -Path $entry.PSPath -ErrorAction SilentlyContinue
            if (-not $props) {
                continue
            }

            $displayName = [string]$props.DisplayName
            if ($displayName -notmatch '(?i)vlc') {
                continue
            }

            $installLocation = [string]$props.InstallLocation
            $installLocationExe = Join-SafePath $installLocation 'vlc.exe'
            if ($installLocation -and $installLocationExe -and (Test-Path $installLocationExe)) {
                return $installLocation
            }

            $displayIcon = [string]$props.DisplayIcon
            if ($displayIcon) {
                $iconPath = ($displayIcon -split ',')[0].Trim('"')
                if (Test-Path $iconPath) {
                    if ((Split-Path -Leaf $iconPath) -ieq 'vlc.exe') {
                        return (Split-Path -Parent $iconPath)
                    }
                }
            }
        }
    }

    $command = Get-Command vlc.exe -ErrorAction SilentlyContinue
    if ($command -and $command.Source -and (Test-Path $command.Source)) {
        return (Split-Path -Parent $command.Source)
    }

    # Safe PATH scan that avoids native-command failures under strict error preferences.
    if ($env:Path) {
        $pathEntries = $env:Path -split ';' | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
        foreach ($entry in $pathEntries) {
            $candidate = Join-SafePath $entry.Trim() 'vlc.exe'
            if ($candidate -and (Test-Path $candidate)) {
                return (Split-Path -Parent $candidate)
            }
        }
    }

    return $null
}

$resolvedVlcRoot = Resolve-VlcInstallRoot

$vlcExe = $null
if ($resolvedVlcRoot) {
    $vlcExe = Join-SafePath $resolvedVlcRoot 'vlc.exe'
    if (-not (Test-Path $vlcExe)) {
        $vlcExe = $null
    }
}

function Resolve-BrowserPath {
    $candidates = @(
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
    )

    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) {
            return $candidate
        }
    }

    return $null
}

function Resolve-ScriptRoot {
    if (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) {
        return $PSScriptRoot
    }

    if (-not [string]::IsNullOrWhiteSpace($PSCommandPath)) {
        return (Split-Path -Parent $PSCommandPath)
    }

    $baseDir = [System.AppContext]::BaseDirectory
    if (-not [string]::IsNullOrWhiteSpace($baseDir)) {
        return $baseDir.TrimEnd('\\')
    }

    return $null
}

New-Item -ItemType Directory -Force -Path $OutputRoot | Out-Null

$defaultAuthorsText = 'Trial VLC fork for youtubelink streaming and local mp3+mp4 playback Authored by River Lyle Reuveni'
$authorsText = $defaultAuthorsText
if (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) {
    $repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    if ($repoRoot) {
        $authorsPath = Join-SafePath $repoRoot 'AUTHORS.TXT'
        if ($authorsPath -and (Test-Path $authorsPath)) {
            $existingAuthors = (Get-Content -Path $authorsPath -Raw -ErrorAction SilentlyContinue).Trim()
            if (-not [string]::IsNullOrWhiteSpace($existingAuthors)) {
                $authorsText = $existingAuthors
            }
        }
    }
}
Set-Content -Path (Join-Path $OutputRoot 'AUTHORS.TXT') -Value $authorsText -Encoding ASCII

# Copy core binaries when VLC root is available.
if ($vlcExe) {
    Copy-Item $vlcExe (Join-Path $OutputRoot 'vlc.exe') -Force
    if (Test-Path (Join-Path $resolvedVlcRoot 'libvlc.dll')) {
        Copy-Item (Join-Path $resolvedVlcRoot 'libvlc.dll') (Join-Path $OutputRoot 'libvlc.dll') -Force
    }
    if (Test-Path (Join-Path $resolvedVlcRoot 'libvlccore.dll')) {
        Copy-Item (Join-Path $resolvedVlcRoot 'libvlccore.dll') (Join-Path $OutputRoot 'libvlccore.dll') -Force
    }
}

# Conservative plugin allowlist (adjust after smoke tests).
$allowPluginDirs = @(
    'plugins\\access',
    'plugins\\access_output',
    'plugins\\audio_filter',
    'plugins\\audio_mixer',
    'plugins\\audio_output',
    'plugins\\codec',
    'plugins\\demux',
    'plugins\\meta_engine',
    'plugins\\packetizer',
    'plugins\\playlist',
    'plugins\\stream_filter',
    'plugins\\text_renderer',
    'plugins\\video_chroma',
    'plugins\\video_filter',
    'plugins\\video_output'
)

if ($vlcExe) {
    foreach ($rel in $allowPluginDirs) {
        $src = Join-Path $resolvedVlcRoot $rel
        if (Test-Path $src) {
            $dst = Join-Path $OutputRoot $rel
            New-Item -ItemType Directory -Force -Path $dst | Out-Null
            Copy-Item (Join-Path $src '*') $dst -Recurse -Force
        }
    }
}

# Include web UI template for your forked player flow.
$scriptRoot = Resolve-ScriptRoot
$playerRoot = $null
if (-not [string]::IsNullOrWhiteSpace($scriptRoot)) {
    $playerRoot = Split-Path -Parent $scriptRoot
}
$webUiSrc = Join-SafePath $playerRoot 'webui'
$webUiDst = Join-Path $OutputRoot 'glitch-canvas-webui'
if ($webUiSrc -and (Test-Path $webUiSrc)) {
    New-Item -ItemType Directory -Force -Path $webUiDst | Out-Null
    Copy-Item (Join-Path $webUiSrc '*') $webUiDst -Recurse -Force
}

$launcherPath = Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.cmd'
$browserPath = Resolve-BrowserPath
if ($browserPath) {
    $launcher = @"
@echo off
setlocal
set "BROWSER_PATH=$browserPath"
set "APP_URL=file:///%~dp0glitch-canvas-webui/glitch-canvas-youtube.html"
set "APP_PROFILE=%LOCALAPPDATA%\GlitchCanvasPlayerProfile"
start "" "%BROWSER_PATH%" --app="%APP_URL%" --user-data-dir="%APP_PROFILE%"
endlocal
"@
} else {
    $launcher = @"
@echo off
setlocal
set "APP_URL=file:///%~dp0glitch-canvas-webui/glitch-canvas-youtube.html"
start "" "%APP_URL%"
endlocal
"@
}

Set-Content -Path $launcherPath -Value $launcher -Encoding ASCII

if ($resolvedVlcRoot -and $vlcExe) {
    Write-Host "Using VLC root: $resolvedVlcRoot"
} else {
    Write-Warning "VLC root was not auto-detected. Installed web app launcher only. To package VLC binaries, rerun with -VlcInstallRoot."
}
Write-Host "Minimal layout created at: $OutputRoot"
Write-Host "Launcher created: $launcherPath"
if (-not ($webUiSrc -and (Test-Path $webUiSrc))) {
    Write-Warning "Web UI source folder not found from script context. Copy webui files manually if needed."
}

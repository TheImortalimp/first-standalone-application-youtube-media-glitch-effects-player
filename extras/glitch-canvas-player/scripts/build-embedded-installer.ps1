param(
    [string]$VlcInstallRoot,
    [string]$VlcZipUrl = 'https://download.videolan.org/pub/videolan/vlc/3.0.21/win64/vlc-3.0.21-win64.zip',
    [string]$OutputExe = "extras\\glitch-canvas-player\\dist\\glitch-canvas-minimal-installer-embedded.exe",
    [switch]$NoPrompt
)

$ErrorActionPreference = 'Stop'

function Join-SafePath {
    param([string]$Base, [string]$Child)
    if ([string]::IsNullOrWhiteSpace($Base) -or [string]::IsNullOrWhiteSpace($Child)) {
        return $null
    }
    return Join-Path $Base $Child
}

function Resolve-VlcInstallRoot {
    param([string]$Explicit, [bool]$AllowPrompt)

    if ($Explicit) {
        $trimmed = $Explicit.Trim('"')
        $exe = Join-SafePath $trimmed 'vlc.exe'
        if ($exe -and (Test-Path $exe)) { return $trimmed }
    }

    $candidates = @(
        'C:\Program Files\VideoLAN\VLC',
        'C:\Program Files (x86)\VideoLAN\VLC',
        $env:VLC_INSTALL_ROOT
    )
    foreach ($candidate in $candidates) {
        $exe = Join-SafePath $candidate 'vlc.exe'
        if ($exe -and (Test-Path $exe)) { return $candidate }
    }

    if ($AllowPrompt) {
        try {
            Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue | Out-Null
            $dialog = New-Object System.Windows.Forms.FolderBrowserDialog
            $dialog.Description = 'Select VLC install folder (contains vlc.exe) for embedded packaging.'
            $dialog.ShowNewFolderButton = $false
            if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
                $selected = $dialog.SelectedPath
                $exe = Join-SafePath $selected 'vlc.exe'
                if ($exe -and (Test-Path $exe)) { return $selected }
            }
        } catch {
        }
    }

    return $null
}

function Download-And-ExtractVlc {
    param(
        [Parameter(Mandatory = $true)]
        [string]$ZipUrl,
        [Parameter(Mandatory = $true)]
        [string]$TempBase
    )

    $zipPath = Join-SafePath $TempBase 'vlc-download.zip'
    $extractPath = Join-SafePath $TempBase 'vlc-extract'
    New-Item -ItemType Directory -Force -Path $extractPath | Out-Null

    Invoke-WebRequest -Uri $ZipUrl -OutFile $zipPath -UseBasicParsing
    Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force

    $vlcExe = Get-ChildItem -Path $extractPath -Recurse -Filter 'vlc.exe' -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $vlcExe) {
        throw "Downloaded VLC archive did not contain vlc.exe from URL: $ZipUrl"
    }

    return $vlcExe.DirectoryName
}

function Resolve-BrowserPath {
    $candidates = @(
        'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files\Google\Chrome\Application\chrome.exe',
        'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
    )
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

$resolvedRoot = Resolve-VlcInstallRoot -Explicit $VlcInstallRoot -AllowPrompt (-not $NoPrompt)
$downloadBase = $null
if (-not $resolvedRoot) {
    $downloadBase = Join-SafePath $env:TEMP ('gc_vlc_dl_' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $downloadBase | Out-Null
    $resolvedRoot = Download-And-ExtractVlc -ZipUrl $VlcZipUrl -TempBase $downloadBase
}

$repoRoot = (Get-Location).Path
$webUiRoot = Join-SafePath $repoRoot 'extras\\glitch-canvas-player\\webui'
if (-not (Test-Path (Join-SafePath $webUiRoot 'glitch-canvas-youtube.html'))) {
    throw 'Missing web UI source files under extras\\glitch-canvas-player\\webui.'
}

$defaultAuthorsText = 'Trial VLC fork for youtubelink streaming and local mp3+mp4 playback Authored by River Lyle Reuveni'
$authorsPath = Join-SafePath $repoRoot 'AUTHORS.TXT'
$authorsText = $defaultAuthorsText
if ($authorsPath -and (Test-Path $authorsPath)) {
    $existingAuthors = (Get-Content -Path $authorsPath -Raw -ErrorAction SilentlyContinue).Trim()
    if (-not [string]::IsNullOrWhiteSpace($existingAuthors)) {
        $authorsText = $existingAuthors
    }
}

$tempRoot = Join-SafePath $env:TEMP ('gc_embed_' + [Guid]::NewGuid().ToString('N'))
$payloadRoot = Join-SafePath $tempRoot 'payload'
$payloadZip = Join-SafePath $tempRoot 'payload.zip'
New-Item -ItemType Directory -Force -Path $payloadRoot | Out-Null

$coreFiles = @('vlc.exe', 'libvlc.dll', 'libvlccore.dll')
foreach ($file in $coreFiles) {
    $src = Join-SafePath $resolvedRoot $file
    if ($src -and (Test-Path $src)) {
        Copy-Item $src (Join-SafePath $payloadRoot $file) -Force
    }
}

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

foreach ($rel in $allowPluginDirs) {
    $src = Join-SafePath $resolvedRoot $rel
    if ($src -and (Test-Path $src)) {
        $dst = Join-SafePath $payloadRoot $rel
        New-Item -ItemType Directory -Force -Path $dst | Out-Null
        Copy-Item (Join-SafePath $src '*') $dst -Recurse -Force
    }
}

$payloadWebUi = Join-SafePath $payloadRoot 'glitch-canvas-webui'
New-Item -ItemType Directory -Force -Path $payloadWebUi | Out-Null
Copy-Item (Join-SafePath $webUiRoot '*') $payloadWebUi -Recurse -Force
Set-Content -Path (Join-SafePath $payloadRoot 'AUTHORS.TXT') -Value $authorsText -Encoding ASCII

Compress-Archive -Path (Join-SafePath $payloadRoot '*') -DestinationPath $payloadZip -Force
$payloadB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($payloadZip))
$browserPath = Resolve-BrowserPath

$template = @'
param(
    [string]$OutputRoot = "$env:USERPROFILE\Desktop\glitch-canvas-vlc-embedded"
)

$ErrorActionPreference = 'Stop'
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}

if ([string]::IsNullOrWhiteSpace($OutputRoot)) {
    if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        $OutputRoot = Join-Path $env:LOCALAPPDATA 'glitch-canvas-vlc-embedded'
    } elseif (-not [string]::IsNullOrWhiteSpace($env:TEMP)) {
        $OutputRoot = Join-Path $env:TEMP 'glitch-canvas-vlc-embedded'
    } else {
        $OutputRoot = '.\\glitch-canvas-vlc-embedded'
    }
}

New-Item -ItemType Directory -Force -Path $OutputRoot | Out-Null

$payloadB64 = '__PAYLOAD_B64__'

$zipPath = Join-Path $env:TEMP ("gc_embed_payload_" + [guid]::NewGuid().ToString('N') + '.zip')
[IO.File]::WriteAllBytes($zipPath, [Convert]::FromBase64String($payloadB64))
Expand-Archive -Path $zipPath -DestinationPath $OutputRoot -Force
Remove-Item $zipPath -Force -ErrorAction SilentlyContinue

$startupScriptPath = Join-Path $OutputRoot 'Start-Glitch-Canvas-Player.ps1'
$startupScriptLines = @(
    'param()',
    '',
    '$ErrorActionPreference = ''Stop''',
    '',
    '$root = Split-Path -Parent $PSCommandPath',
    '$webRoot = Join-Path $root ''glitch-canvas-webui''',
    '$startPage = ''glitch-canvas-youtube.html''',
    '',
    '$browser = ''__BROWSER_PATH__''',
    'if ([string]::IsNullOrWhiteSpace($browser) -or -not (Test-Path $browser)) {',
    '    $browserCandidates = @(',
    '        ''C:\Program Files\Microsoft\Edge\Application\msedge.exe'',',
    '        ''C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'',',
    '        ''C:\Program Files\Google\Chrome\Application\chrome.exe'',',
    '        ''C:\Program Files (x86)\Google\Chrome\Application\chrome.exe''',
    '    )',
    '    $browser = $null',
    '    foreach ($candidate in $browserCandidates) {',
    '        if (Test-Path $candidate) {',
    '            $browser = $candidate',
    '            break',
    '        }',
    '    }',
    '}',
    '',
    '$port = 38477',
    '$appUrl = "http://127.0.0.1:$port/$startPage"',
    '$serverScript = @''',
    'param([string]$Root,[int]$Port)',
    '$ErrorActionPreference = ''Stop''',
    '$root = (Resolve-Path $Root).Path',
    '$listener = [System.Net.HttpListener]::new()',
    '$listener.Prefixes.Add(''http://127.0.0.1:'' + $Port + ''/'')',
    'try { $listener.Start() } catch { exit 0 }',
    'while ($true) {',
    '    $ctx = $listener.GetContext()',
    '    $path = $ctx.Request.Url.AbsolutePath',
    '    if ([string]::IsNullOrWhiteSpace($path) -or $path -eq ''/'') { $path = ''/glitch-canvas-youtube.html'' }',
    '    $rel = [System.Uri]::UnescapeDataString($path.TrimStart(''/'')).Replace(''/'',''\'')',
    '    $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel))',
    '    if (-not $file.StartsWith($root,[System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $file -PathType Leaf)) {',
    '        $ctx.Response.StatusCode = 404',
    '        $ctx.Response.Close()',
    '        continue',
    '    }',
    '    $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()',
    '    $ct = switch($ext) {',
    '        ''.html'' {''text/html; charset=utf-8''}',
    '        ''.css'' {''text/css; charset=utf-8''}',
    '        ''.js'' {''application/javascript; charset=utf-8''}',
    '        ''.json'' {''application/json; charset=utf-8''}',
    '        ''.svg'' {''image/svg+xml''}',
    '        ''.png'' {''image/png''}',
    '        ''.jpg'' {''image/jpeg''}',
    '        ''.jpeg'' {''image/jpeg''}',
    '        ''.gif'' {''image/gif''}',
    '        ''.webp'' {''image/webp''}',
    '        ''.ico'' {''image/x-icon''}',
    '        default {''application/octet-stream''}',
    '    }',
    '    if ($ctx.Request.HttpMethod -eq ''HEAD'') {',
    '        $ctx.Response.ContentType = $ct',
    '        $ctx.Response.StatusCode = 200',
    '        $ctx.Response.Close()',
    '        continue',
    '    }',
    '    $bytes = [System.IO.File]::ReadAllBytes($file)',
    '    $ctx.Response.ContentType = $ct',
    '    $ctx.Response.ContentLength64 = $bytes.Length',
    '    $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length)',
    '    $ctx.Response.Close()',
    '}',
    '''@',
    '',
    '$serverScriptPath = Join-Path $env:TEMP (''gc_localhost_server_'' + [Guid]::NewGuid().ToString(''N'') + ''.ps1'')',
    'Set-Content -Path $serverScriptPath -Value $serverScript -Encoding UTF8',
    'Start-Process -FilePath ''powershell.exe'' -WindowStyle Hidden -ArgumentList @(''-NoProfile'', ''-ExecutionPolicy'', ''Bypass'', ''-WindowStyle'', ''Hidden'', ''-File'', $serverScriptPath, ''-Root'', $webRoot, ''-Port'', $port) | Out-Null',
    '',
    '$ready = $false',
    'for ($i = 0; $i -lt 30; $i++) {',
    '    try {',
    '        $resp = Invoke-WebRequest -Uri $appUrl -Method Head -UseBasicParsing -TimeoutSec 2',
    '        if ($resp.StatusCode -ge 200) {',
    '            $ready = $true',
    '            break',
    '        }',
    '    } catch {',
    '    }',
    '    Start-Sleep -Milliseconds 200',
    '}',
    '',
    'if (-not $ready) {',
    '    throw ''Local web UI server failed to start.''' ,
    '}',
    '',
    'if ($browser) {',
    '    $appProfile = Join-Path $env:LOCALAPPDATA ''GlitchCanvasPlayerProfile''',
    '    Start-Process -FilePath $browser -ArgumentList @(''--app='' + $appUrl, ''--user-data-dir='' + $appProfile, ''--no-first-run'') | Out-Null',
    '} else {',
    '    Start-Process -FilePath $appUrl | Out-Null',
    '}'
)
$startupScript = [string]::Join([Environment]::NewLine, $startupScriptLines)
Set-Content -Path $startupScriptPath -Value $startupScript -Encoding UTF8

$launcherPath = Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.cmd'
$launcher = @"
@echo off
start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0Start-Glitch-Canvas-Player.ps1"
"@
Set-Content -Path $launcherPath -Value $launcher -Encoding ASCII
Write-Host "Embedded package installed to: $OutputRoot"
Write-Host "Launcher: $launcherPath"
'@

$scriptContent = $template.Replace('__PAYLOAD_B64__', $payloadB64)
if ($browserPath) {
    $escapedBrowser = $browserPath.Replace("'", "''")
    $scriptContent = $scriptContent.Replace('__BROWSER_PATH__', $escapedBrowser)
} else {
    $scriptContent = $scriptContent.Replace('__BROWSER_PATH__', '')
}

$generatedScript = Join-SafePath $tempRoot 'embedded-installer.generated.ps1'
Set-Content -Path $generatedScript -Value $scriptContent -Encoding UTF8

Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
Import-Module ps2exe

$outDir = Split-Path -Parent $OutputExe
if (-not [string]::IsNullOrWhiteSpace($outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

Invoke-ps2exe -inputFile $generatedScript -outputFile $OutputExe -noConsole

if ($downloadBase -and (Test-Path $downloadBase)) {
    Remove-Item -Recurse -Force $downloadBase -ErrorAction SilentlyContinue
}

Write-Host "Embedded installer generated: $OutputExe"

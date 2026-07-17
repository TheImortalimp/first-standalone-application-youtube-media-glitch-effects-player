param(
    [ValidateSet('win64', 'win32')]
    [string]$VlcArch = 'win64',
    [string]$VlcVersion = '3.0.21',
    [string]$VlcZipUrl,
    [string]$OutputExe = 'extras\\glitch-canvas-player\\dist\\glitch-canvas-bootstrap-installer+youtube-mp4-mp3-win64-r3.exe'
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($VlcZipUrl)) {
    $VlcZipUrl = "https://download.videolan.org/pub/videolan/vlc/$VlcVersion/$VlcArch/vlc-$VlcVersion-$VlcArch.zip"
}

if ($VlcArch -eq 'win64' -and $VlcZipUrl -notmatch '(?i)win64') {
    throw "Refusing to build: VlcArch is win64 but URL is not win64: $VlcZipUrl"
}

$repoRoot = (Get-Location).Path
$webUiRoot = Join-Path $repoRoot 'extras\\glitch-canvas-player\\webui'
if (-not (Test-Path (Join-Path $webUiRoot 'glitch-canvas-youtube.html'))) {
    throw 'Missing web UI files under extras\\glitch-canvas-player\\webui.'
}

$defaultAuthorsText = 'Trial VLC fork for youtubelink streaming and local mp3+mp4 playback Authored by River Lyle Reuveni'
$authorsPath = Join-Path $repoRoot 'AUTHORS.TXT'
$authorsText = $defaultAuthorsText
if (Test-Path $authorsPath) {
    $existingAuthors = (Get-Content -Path $authorsPath -Raw -ErrorAction SilentlyContinue).Trim()
    if (-not [string]::IsNullOrWhiteSpace($existingAuthors)) {
        $authorsText = $existingAuthors
    }
}
$authorsB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($authorsText + [Environment]::NewLine))

$tmp = Join-Path $env:TEMP ('gc_bootstrap_' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

$vlcZipPath = Join-Path $tmp 'vlc-runtime.zip'
Invoke-WebRequest -Uri $VlcZipUrl -OutFile $vlcZipPath -UseBasicParsing

# Basic ZIP signature validation to avoid HTML/error payloads.
$header = [System.BitConverter]::ToString((Get-Content -Path $vlcZipPath -Encoding Byte -TotalCount 4))
if ($header -ne '50-4B-03-04') {
    throw "Downloaded VLC payload is not a ZIP archive. Header: $header"
}

$webZip = Join-Path $tmp 'webui.zip'
Compress-Archive -Path (Join-Path $webUiRoot '*') -DestinationPath $webZip -Force

$vlcZipB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($vlcZipPath))
$webB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($webZip))

$webView2IndexUrl = 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/index.json'
$webView2Versions = (Invoke-RestMethod -Uri $webView2IndexUrl -UseBasicParsing).versions
$webView2Version = $webView2Versions | Where-Object { $_ -notmatch '-' } | Select-Object -Last 1
if ([string]::IsNullOrWhiteSpace($webView2Version)) {
    throw 'Could not resolve Microsoft.Web.WebView2 package version from NuGet.'
}

$webView2Pkg = Join-Path $tmp ('microsoft.web.webview2.' + $webView2Version + '.nupkg')
$webView2PkgUrl = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$webView2Version/microsoft.web.webview2.$webView2Version.nupkg"
Invoke-WebRequest -Uri $webView2PkgUrl -OutFile $webView2Pkg -UseBasicParsing

$webView2Extract = Join-Path $tmp 'webview2-sdk'
$webView2Zip = Join-Path $tmp ('microsoft.web.webview2.' + $webView2Version + '.zip')
Copy-Item -Path $webView2Pkg -Destination $webView2Zip -Force
Expand-Archive -Path $webView2Zip -DestinationPath $webView2Extract -Force

$wvCoreDllPath = Join-Path $webView2Extract 'lib\net462\Microsoft.Web.WebView2.Core.dll'
$wvWinFormsDllPath = Join-Path $webView2Extract 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
$wvLoaderDllPath = Join-Path $webView2Extract 'runtimes\win-x64\native\WebView2Loader.dll'
if (-not (Test-Path $wvCoreDllPath) -or -not (Test-Path $wvWinFormsDllPath) -or -not (Test-Path $wvLoaderDllPath)) {
    throw 'WebView2 SDK package missing required runtime files for net462/win-x64.'
}

$wvCoreB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($wvCoreDllPath))
$wvWinFormsB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($wvWinFormsDllPath))
$wvLoaderB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($wvLoaderDllPath))

$webView2StandaloneUrl = 'https://go.microsoft.com/fwlink/?linkid=2124701'
$webView2StandalonePath = Join-Path $tmp 'MicrosoftEdgeWebView2RuntimeInstallerX64.exe'
Invoke-WebRequest -Uri $webView2StandaloneUrl -OutFile $webView2StandalonePath -UseBasicParsing
$webView2InstallerB64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($webView2StandalonePath))

$hostScriptContent = @'
param(
    [string]$WebUiRoot
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($WebUiRoot)) {
    $WebUiRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'glitch-canvas-webui'
}

if ([System.Threading.Thread]::CurrentThread.ApartmentState -ne [System.Threading.ApartmentState]::STA) {
    $argLine = "-NoProfile -ExecutionPolicy Bypass -STA -File `"$PSCommandPath`" -WebUiRoot `"$WebUiRoot`""
    Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList $argLine
    exit
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Get-WebView2RuntimeExecutable {
    $runtimeRoots = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\EdgeWebView\Application'),
        (Join-Path $env:ProgramFiles 'Microsoft\EdgeWebView\Application'),
        (Join-Path $env:LOCALAPPDATA 'Microsoft\EdgeWebView\Application')
    )

    foreach ($root in $runtimeRoots) {
        if (-not (Test-Path $root)) {
            continue
        }

        $versions = Get-ChildItem -Path $root -Directory -ErrorAction SilentlyContinue |
            Sort-Object -Property Name -Descending
        foreach ($versionDir in $versions) {
            $candidate = Join-Path $versionDir.FullName 'msedgewebview2.exe'
            if (Test-Path $candidate) {
                return $candidate
            }
        }
    }

    return $null
}

function Test-WebView2RuntimeInstalled {
    if (Get-WebView2RuntimeExecutable) {
        return $true
    }

    $keys = @(
        'HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
        'HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    )
    foreach ($key in $keys) {
        if (Test-Path $key) {
            $value = (Get-ItemProperty -Path $key -Name 'pv' -ErrorAction SilentlyContinue).pv
            if (-not [string]::IsNullOrWhiteSpace($value)) {
                return $true
            }
        }
    }
    return $false
}

function Test-WebView2RuntimeHealthy {
    $runtimeExe = Get-WebView2RuntimeExecutable
    if (-not $runtimeExe) {
        return $false
    }

    try {
        $sig = Get-AuthenticodeSignature -FilePath $runtimeExe -ErrorAction Stop
        if ($sig.Status -eq 'Valid' -and $sig.SignerCertificate -and $sig.SignerCertificate.Subject -match 'Microsoft') {
            return $true
        }
    } catch {
    }

    return $false
}

function Test-WebView2InstallerTrusted {
    param(
        [string]$InstallerPath
    )

    if ([string]::IsNullOrWhiteSpace($InstallerPath) -or -not (Test-Path $InstallerPath)) {
        return $false
    }

    try {
        $sig = Get-AuthenticodeSignature -FilePath $InstallerPath -ErrorAction Stop
        return ($sig.Status -eq 'Valid' -and $sig.SignerCertificate -and $sig.SignerCertificate.Subject -match 'Microsoft')
    } catch {
        return $false
    }
}

function Test-WebView2RuntimeRepairNeeded {
    param(
        [System.Exception]$Exception
    )

    if ($null -eq $Exception) {
        return (-not (Test-WebView2RuntimeInstalled))
    }

    $typeName = $Exception.GetType().FullName
    if ($typeName -match 'WebView2RuntimeNotFoundException') {
        return $true
    }

    $exceptionText = $Exception.ToString().ToLowerInvariant()
    if ($exceptionText -match 'integrity|signature|corrupt') {
        return $true
    }

    # Common missing-runtime/file-not-found HRESULT values from WebView2 startup paths.
    $missingRuntimeHResults = @(
        -2147024894, # 0x80070002
        -2147024770, # 0x8007007E
        -2147023728, # 0x80070490
        -2147023504  # 0x80070570
    )

    if ($missingRuntimeHResults -contains $Exception.HResult) {
        return $true
    }

    return (-not (Test-WebView2RuntimeInstalled))
}

function Ensure-WebView2Runtime {
    if (Test-WebView2RuntimeHealthy) {
        return $true
    }

    $runtimePresent = Test-WebView2RuntimeInstalled

    $localInstaller = Join-Path $hostRoot 'WebView2RuntimeInstaller.exe'
    if (Test-WebView2InstallerTrusted -InstallerPath $localInstaller) {
        try {
            $primaryArgs = if ($runtimePresent) { @('/silent', '/repair') } else { @('/silent', '/install') }
            $localProc = Start-Process -FilePath $localInstaller -ArgumentList $primaryArgs -WindowStyle Hidden -PassThru
            $null = $localProc.WaitForExit(300000)

            # Some runtime installer builds only accept /install; retry once when repair did not resolve integrity.
            if ($runtimePresent -and -not (Test-WebView2RuntimeHealthy)) {
                $retryProc = Start-Process -FilePath $localInstaller -ArgumentList '/silent', '/install' -WindowStyle Hidden -PassThru
                $null = $retryProc.WaitForExit(300000)
            }
        } catch {
        }

        if (Test-WebView2RuntimeHealthy) {
            return $true
        }
    }

    $installerUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'
    $installerPath = Join-Path $env:TEMP ('webview2-runtime-bootstrap-' + [Guid]::NewGuid().ToString('N') + '.exe')

    try {
        Invoke-WebRequest -Uri $installerUrl -OutFile $installerPath -UseBasicParsing
        if (-not (Test-WebView2InstallerTrusted -InstallerPath $installerPath)) {
            return $false
        }

        $primaryArgs = if ($runtimePresent) { @('/silent', '/repair') } else { @('/silent', '/install') }
        $proc = Start-Process -FilePath $installerPath -ArgumentList $primaryArgs -WindowStyle Hidden -PassThru
        $null = $proc.WaitForExit(180000)

        if ($runtimePresent -and -not (Test-WebView2RuntimeHealthy)) {
            $retryProc = Start-Process -FilePath $installerPath -ArgumentList '/silent', '/install' -WindowStyle Hidden -PassThru
            $null = $retryProc.WaitForExit(180000)
        }
    } catch {
        return $false
    } finally {
        Remove-Item -Path $installerPath -Force -ErrorAction SilentlyContinue
    }

    Start-Sleep -Milliseconds 800
    return (Test-WebView2RuntimeHealthy)
}

function Start-BrowserAppFallback {
    param(
        [string]$RootPath
    )

    $browserCandidates = @(
        'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        'C:\Program Files\Google\Chrome\Application\chrome.exe',
        'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
    )

    $browser = $null
    foreach ($candidate in $browserCandidates) {
        if (Test-Path $candidate) {
            $browser = $candidate
            break
        }
    }

    if (-not $browser) {
        return $false
    }

    $port = 38477
    $appUrl = "http://127.0.0.1:$port/glitch-canvas-youtube.html"
    $serverScript = @"
param([string]$Root,[int]$Port)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path $Root).Path
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add('http://127.0.0.1:' + $Port + '/')
try { $listener.Start() } catch { exit 0 }
while ($true) {
    $ctx = $listener.GetContext()
    $path = $ctx.Request.Url.AbsolutePath
    if ([string]::IsNullOrWhiteSpace($path) -or $path -eq '/') { $path = '/glitch-canvas-youtube.html' }
    $rel = [System.Uri]::UnescapeDataString($path.TrimStart('/')).Replace('/','\\')
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    if (-not $file.StartsWith($root,[System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $file -PathType Leaf)) {
        $ctx.Response.StatusCode = 404
        $ctx.Response.Close()
        continue
    }
    $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
    $ct = switch($ext) {
        '.html' {'text/html; charset=utf-8'}
        '.css' {'text/css; charset=utf-8'}
        '.js' {'application/javascript; charset=utf-8'}
        '.json' {'application/json; charset=utf-8'}
        '.svg' {'image/svg+xml'}
        '.png' {'image/png'}
        '.jpg' {'image/jpeg'}
        '.jpeg' {'image/jpeg'}
        '.gif' {'image/gif'}
        '.webp' {'image/webp'}
        '.ico' {'image/x-icon'}
        default {'application/octet-stream'}
    }
    if ($ctx.Request.HttpMethod -eq 'HEAD') {
        $ctx.Response.ContentType = $ct
        $ctx.Response.StatusCode = 200
        $ctx.Response.Close()
        continue
    }
    $bytes = [System.IO.File]::ReadAllBytes($file)
    $ctx.Response.ContentType = $ct
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length)
    $ctx.Response.Close()
}
"@

    try {
        $serverScriptPath = Join-Path $env:TEMP ('gc_localhost_server_' + [Guid]::NewGuid().ToString('N') + '.ps1')
        Set-Content -Path $serverScriptPath -Value $serverScript -Encoding UTF8

        Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', $serverScriptPath, '-Root', $RootPath, '-Port', $port) | Out-Null

        $ready = $false
        for ($i = 0; $i -lt 30; $i++) {
            try {
                $resp = Invoke-WebRequest -Uri $appUrl -Method Head -UseBasicParsing -TimeoutSec 2
                if ($resp.StatusCode -ge 200) {
                    $ready = $true
                    break
                }
            } catch {
            }
            Start-Sleep -Milliseconds 200
        }

        if (-not $ready) {
            return $false
        }

        Start-Process -FilePath $browser -ArgumentList @('--app=' + $appUrl, '--no-first-run', '--disable-sync', '--disable-background-networking', '--disable-default-apps') | Out-Null
        return $true
    } catch {
        return $false
    }
}

$hostRoot = $PSScriptRoot
$env:Path = "$hostRoot;$env:Path"
$coreDll = Join-Path $hostRoot 'Microsoft.Web.WebView2.Core.dll'
$winFormsDll = Join-Path $hostRoot 'Microsoft.Web.WebView2.WinForms.dll'

if (-not (Test-Path $coreDll) -or -not (Test-Path $winFormsDll)) {
    [System.Windows.Forms.MessageBox]::Show('Unable to start player. Install Microsoft Edge WebView2 Runtime and relaunch.', 'Glitch Canvas Player', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
    exit 1
}

[System.Reflection.Assembly]::LoadFrom($coreDll) | Out-Null
[System.Reflection.Assembly]::LoadFrom($winFormsDll) | Out-Null

[System.Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Glitch Canvas Player'
$form.StartPosition = 'CenterScreen'
$form.Width = 1280
$form.Height = 820
$form.MinimumSize = New-Object System.Drawing.Size(980, 620)
$form.BackColor = [System.Drawing.Color]::FromArgb(16, 16, 16)

$webView = New-Object Microsoft.Web.WebView2.WinForms.WebView2
$webView.Dock = [System.Windows.Forms.DockStyle]::Fill
$form.Controls.Add($webView)

$virtualHost = 'player.glitchcanvas.local'
$targetUrl = "https://$virtualHost/glitch-canvas-youtube.html"
$runtimeAttempted = $false

$webView.add_CoreWebView2InitializationCompleted({
    param($sender, $e)
    if (-not $e.IsSuccess) {
        if (-not $runtimeAttempted -and (Test-WebView2RuntimeRepairNeeded -Exception $e.InitializationException) -and (Ensure-WebView2Runtime)) {
            $runtimeAttempted = $true
            try {
                $null = $sender.EnsureCoreWebView2Async($null)
                return
            } catch {
            }
        }

        if (Start-BrowserAppFallback -RootPath $WebUiRoot) {
            $form.Close()
            return
        }

        [System.Windows.Forms.MessageBox]::Show('Unable to start player. Install Microsoft Edge WebView2 Runtime and relaunch.', 'Glitch Canvas Player', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
        $form.Close()
        return
    }

    $sender.CoreWebView2.SetVirtualHostNameToFolderMapping($virtualHost, $WebUiRoot, [Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind]::Allow)
    $sender.CoreWebView2.Settings.AreDefaultContextMenusEnabled = $false
    $sender.CoreWebView2.Settings.AreDevToolsEnabled = $false
    $sender.CoreWebView2.Settings.IsStatusBarEnabled = $false
    $sender.Source = [Uri]$targetUrl
})

try {
    $null = $webView.EnsureCoreWebView2Async($null)
} catch {
    if (-not $runtimeAttempted -and (Test-WebView2RuntimeRepairNeeded -Exception $_.Exception) -and (Ensure-WebView2Runtime)) {
        $runtimeAttempted = $true
        try {
            $null = $webView.EnsureCoreWebView2Async($null)
            [System.Windows.Forms.Application]::Run($form)
            exit 0
        } catch {
        }
    }

    if (Start-BrowserAppFallback -RootPath $WebUiRoot) {
        exit 0
    }

    [System.Windows.Forms.MessageBox]::Show('Unable to start player. Install Microsoft Edge WebView2 Runtime and relaunch.', 'Glitch Canvas Player', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
    exit 1
}

[System.Windows.Forms.Application]::Run($form)
'@
$hostScriptB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($hostScriptContent))

$generated = Join-Path $tmp 'bootstrap.generated.ps1'
$template = @'
param(
    [string]$OutputRoot = "$env:USERPROFILE\Desktop\glitch-canvas-player"
)

$ErrorActionPreference = 'Stop'
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}

if ([string]::IsNullOrWhiteSpace($OutputRoot)) {
    $OutputRoot = Join-Path $env:USERPROFILE 'Desktop\\glitch-canvas-player'
}
New-Item -ItemType Directory -Force -Path $OutputRoot | Out-Null

$vlcZipB64 = '__VLC_ZIP_B64__'
$webZipB64 = '__WEB_B64__'
$webViewCoreB64 = '__WEBVIEW2_CORE_B64__'
$webViewWinFormsB64 = '__WEBVIEW2_WINFORMS_B64__'
$webViewLoaderB64 = '__WEBVIEW2_LOADER_B64__'
$webView2InstallerB64 = '__WEBVIEW2_INSTALLER_B64__'
$hostScriptB64 = '__HOST_SCRIPT_B64__'
$authorsB64 = '__AUTHORS_B64__'

[IO.File]::WriteAllBytes((Join-Path $OutputRoot 'AUTHORS.TXT'), [Convert]::FromBase64String($authorsB64))

$vlcZipPath = Join-Path $env:TEMP ('gc_vlc_runtime_' + [guid]::NewGuid().ToString('N') + '.zip')
[IO.File]::WriteAllBytes($vlcZipPath, [Convert]::FromBase64String($vlcZipB64))
$vlcRuntimeOut = Join-Path $OutputRoot 'vlc-runtime'
New-Item -ItemType Directory -Force -Path $vlcRuntimeOut | Out-Null
Expand-Archive -Path $vlcZipPath -DestinationPath $vlcRuntimeOut -Force
Remove-Item $vlcZipPath -Force -ErrorAction SilentlyContinue

$runtimeExe = Join-Path $vlcRuntimeOut 'vlc.exe'
if (-not (Test-Path $runtimeExe)) {
    $nested = Get-ChildItem -Path $vlcRuntimeOut -Recurse -Filter 'vlc.exe' -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($nested) {
        $runtimeExe = $nested.FullName
    }
}

$webZipPath = Join-Path $env:TEMP ('gc_webui_' + [guid]::NewGuid().ToString('N') + '.zip')
[IO.File]::WriteAllBytes($webZipPath, [Convert]::FromBase64String($webZipB64))
$webUiOut = Join-Path $OutputRoot 'glitch-canvas-webui'
New-Item -ItemType Directory -Force -Path $webUiOut | Out-Null
Expand-Archive -Path $webZipPath -DestinationPath $webUiOut -Force
Remove-Item $webZipPath -Force -ErrorAction SilentlyContinue

$hostOut = Join-Path $OutputRoot 'player-host'
New-Item -ItemType Directory -Force -Path $hostOut | Out-Null
[IO.File]::WriteAllBytes((Join-Path $hostOut 'Microsoft.Web.WebView2.Core.dll'), [Convert]::FromBase64String($webViewCoreB64))
[IO.File]::WriteAllBytes((Join-Path $hostOut 'Microsoft.Web.WebView2.WinForms.dll'), [Convert]::FromBase64String($webViewWinFormsB64))
[IO.File]::WriteAllBytes((Join-Path $hostOut 'WebView2Loader.dll'), [Convert]::FromBase64String($webViewLoaderB64))
[IO.File]::WriteAllBytes((Join-Path $hostOut 'WebView2RuntimeInstaller.exe'), [Convert]::FromBase64String($webView2InstallerB64))

$hostScriptPath = Join-Path $hostOut 'Start-Player-WebView.ps1'
[IO.File]::WriteAllBytes($hostScriptPath, [Convert]::FromBase64String($hostScriptB64))

$legacyVbs = Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.vbs'
if (Test-Path $legacyVbs) {
    Remove-Item -Path $legacyVbs -Force -ErrorAction SilentlyContinue
}

$launcherCmdPath = Join-Path $OutputRoot 'Launch-Glitch-Canvas-Player.cmd'
$launcherCmd = @"
@echo off
start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0player-host\Start-Player-WebView.ps1" -WebUiRoot "%~dp0glitch-canvas-webui"
"@
Set-Content -Path $launcherCmdPath -Value $launcherCmd -Encoding ASCII

if ($runtimeExe -and (Test-Path $runtimeExe)) {
    Write-Host "Resolved VLC executable: $runtimeExe"
} else {
    Write-Warning "VLC runtime executable not found after extraction."
}
Write-Host "Bootstrap package installed to: $OutputRoot"
Write-Host "Launcher: $launcherCmdPath"
'@

$content = $template.Replace('__VLC_ZIP_B64__', $vlcZipB64).Replace('__WEB_B64__', $webB64).Replace('__WEBVIEW2_CORE_B64__', $wvCoreB64).Replace('__WEBVIEW2_WINFORMS_B64__', $wvWinFormsB64).Replace('__WEBVIEW2_LOADER_B64__', $wvLoaderB64).Replace('__WEBVIEW2_INSTALLER_B64__', $webView2InstallerB64).Replace('__HOST_SCRIPT_B64__', $hostScriptB64).Replace('__AUTHORS_B64__', $authorsB64)
Set-Content -Path $generated -Value $content -Encoding UTF8

Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
Import-Module ps2exe

$outDir = Split-Path -Parent $OutputExe
if ($outDir) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
Invoke-ps2exe -inputFile $generated -outputFile $OutputExe -noConsole

Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Write-Host "Bootstrap installer generated: $OutputExe"

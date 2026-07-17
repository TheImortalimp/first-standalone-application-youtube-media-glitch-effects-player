param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('youtube', 'mp4', 'mp3')]
    [string]$Mode,

    [Parameter(Mandatory = $true)]
    [string]$Input,

    [string]$ArtworkPath,

    [string]$VlcPath = "C:\Program Files\VideoLAN\VLC\vlc.exe"
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path $VlcPath)) {
    throw "VLC executable not found at: $VlcPath"
}

function Start-Vlc {
    param([string[]]$Args)
    Write-Host "Launching VLC with mode: $Mode"
    & $VlcPath @Args
}

switch ($Mode) {
    'youtube' {
        # Uses VLC's normal network input stack.
        Start-Vlc -Args @(
            '--no-random',
            '--no-loop',
            '--play-and-exit',
            $Input
        )
    }
    'mp4' {
        if (-not (Test-Path $Input)) {
            throw "MP4 input file not found: $Input"
        }
        Start-Vlc -Args @(
            '--no-random',
            '--no-loop',
            '--play-and-exit',
            $Input
        )
    }
    'mp3' {
        if (-not (Test-Path $Input)) {
            throw "MP3 input file not found: $Input"
        }

        $args = @(
            '--no-random',
            '--no-loop',
            '--play-and-exit'
        )

        if ($ArtworkPath) {
            if (-not (Test-Path $ArtworkPath)) {
                throw "Artwork file not found: $ArtworkPath"
            }
            # Keep an image visible for audio playback where renderer supports it.
            $args += @('--input-slave', $ArtworkPath)
        }

        $args += $Input
        Start-Vlc -Args $args
    }
}

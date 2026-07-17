# Glitch Canvas Minimal VLC Player

This folder defines a constrained player profile for your VLC fork focused on:

- YouTube playback from URL input
- Local MP4 playback
- Local MP3 playback with optional artwork

The goal is to keep implementation scope narrow while preserving VLC stability.

## What this includes

- `webui/` latest Glitch Canvas HTML/CSS UI template
- `scripts/start-player.ps1` launcher wrapper for youtube/mp4/mp3 modes
- `scripts/install-minimal-layout.ps1` script to package a minimal runnable layout
- `docs/STRIP_PLAN.md` step-by-step stripping plan for fork-level integration

## Current model

This is a phase-1 scaffold that constrains features via launcher and packaging.
It does not yet remove all unrelated VLC modules at compile time.

## Quick start (Windows)

1. Build VLC as normal for your target branch.
2. Run `scripts/start-player.ps1` with mode and media input.
3. Optionally run `scripts/install-minimal-layout.ps1` to create a minimal distribution folder.

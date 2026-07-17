# VLC Strip Plan: YouTube + MP4 + MP3/Artwork

## Target behavior

- Keep only the user-facing flows below in the forked app:
  - YouTube URL playback
  - Local MP4 file playback
  - Local MP3 playback with album-art style display

## Functional mapping

- YouTube input:
  - Source: Web UI URL field (`glitch-canvas-youtube.html`)
  - Backend path: VLC network input (YouTube extraction stack)
- MP4 input:
  - Source: Web UI local file picker
  - Backend path: normal local file playback
- MP3 + artwork:
  - Source: MP3 local file + optional image file from launcher
  - Backend path: audio playback + visualized static artwork

## Fork tasks

- [ ] Add a small wrapper entrypoint that only accepts youtube/mp4/mp3 modes.
- [ ] Hide/disable unrelated menu pathways in Qt UI for this fork build profile.
- [ ] Keep only required plugins in release package:
  - core demux/codec outputs needed for MP4 and MP3
  - network/http stack for YouTube source
  - subtitle/equalizer/transcode plugins removed from release package unless required
- [ ] Add reproducible packaging script with allowlist copy strategy.
- [ ] Add smoke tests for all three playback modes.

## Compiler/build scope

- Phase 1: Runtime-constrained profile (implemented here via scripts).
- Phase 2: Compile-time pruning by module allowlist once playback matrix is stable.

## Risks

- YouTube extraction may fail when upstream site behavior changes.
- Over-pruning modules can break playback silently; use allowlist + tests.
- MP3 artwork display behavior can vary by renderer/output path.

## Acceptance criteria

- [ ] YouTube URL plays from launcher mode `youtube`.
- [ ] Local MP4 plays from launcher mode `mp4`.
- [ ] Local MP3 plays from launcher mode `mp3` with artwork shown if provided.
- [ ] Packaged output runs without exposing unrelated feature paths.

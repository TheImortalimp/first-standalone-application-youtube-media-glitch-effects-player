Glitch Canvas Open Test Build

Purpose
- Provide a public test build that anyone can download, run, and validate.
- Keep testing transparent and reproducible for this project.

Current Test Focus
- WebView2 startup and runtime detection behavior.
- Local YouTube-link streaming flow in the Glitch Canvas UI.
- Local MP3 and MP4 playback flow.
- Packaging integrity (including AUTHORS.TXT in output).

How To Test
1. Download the latest prerelease asset from GitHub Releases.
2. Verify SHA256 hash before running.
3. Run the installer and choose an output folder.
4. Start Launch-Glitch-Canvas-Player.cmd from the output folder.
5. Validate that the app launches and UI loads.
6. Confirm playback behavior for at least one MP3, one MP4, and one YouTube link.
7. Confirm AUTHORS.TXT exists in the installed output root.

What To Report
- OS version and architecture.
- Release tag tested.
- Exact steps performed.
- Expected behavior vs actual behavior.
- Logs, screenshots, and reproduction details.

Security / Trust Notes
- Builds are generated from source in this repository.
- Hashes are published with each prerelease.
- Testers should not run unsigned binaries from untrusted mirrors.

Browser-Only Build Workflow (No WebView2)
1. Build:
	- powershell -NoProfile -ExecutionPolicy Bypass -File extras\\glitch-canvas-player\\scripts\\build-browser-only-release.ps1
2. Smoke test:
	- powershell -NoProfile -ExecutionPolicy Bypass -File extras\\glitch-canvas-player\\scripts\\smoke-test-browser-only-installer.ps1
3. Share artifact:
	- extras\\glitch-canvas-player\\dist\\glitch-canvas-browser-only-installer-win64.exe

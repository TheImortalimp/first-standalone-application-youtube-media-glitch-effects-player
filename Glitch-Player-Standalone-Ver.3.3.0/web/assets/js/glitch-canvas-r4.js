(() => {
  const body = document.body;
  const effectsWrapper = document.getElementById('effects-wrapper');
  const video = document.getElementById('video');
  const audioPlayer = document.getElementById('audioPlayer');
  const artworkLayer = document.getElementById('artworkLayer');
  const ytWarpShell = document.getElementById('ytWarpShell');
  const ytPlayerFrame = document.getElementById('ytPlayerFrame');

  const ytInput = document.getElementById('ytInput');
  const openFileBtn = document.getElementById('openFileBtn');
  const fileInput = document.getElementById('fileInput');
  const startBtn = document.getElementById('startBtn');
  const wiredBtn = document.getElementById('wired-btn');
  const statusLine = document.getElementById('statusLine');

  const randomizeBtn = document.getElementById('randomizeBtn');
  const autoGlitchBtn = document.getElementById('autoGlitchBtn');
  const continualRandomizeBtn = document.getElementById('continualRandomizeBtn');
  const aiWarpBtn = document.getElementById('aiWarpBtn');
  const ghostProtocolBtn = document.getElementById('ghostProtocolBtn');

  const presetToggleBtn = document.getElementById('preset-toggle-btn');
  const presetContainer = document.getElementById('preset-dropdown-container');
  const presetSelect = document.querySelector('.preset-dropdown');
  const presetNameInput = document.querySelector('.preset-name-input');
  const presetSaveBtn = document.querySelector('.preset-save-btn');
  const presetDeleteBtn = document.querySelector('.preset-delete-btn');
  const presetDeleteAllBtn = document.querySelector('.preset-delete-all-btn');
  const presetPrevBtn = document.querySelector('.preset-nav-btn.left');
  const presetNextBtn = document.querySelector('.preset-nav-btn.right');
  const currentPresetDisplay = document.getElementById('current-preset-display');

  const prevBtn = document.getElementById('prevBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const nextBtn = document.getElementById('nextBtn');
  const muteBtn = document.getElementById('muteBtn');
  const seekBar = document.getElementById('seekBar');
  const volumeBar = document.getElementById('volumeBar');
  const timeReadout = document.getElementById('timeReadout');
  const playlist = document.getElementById('playlist');

  const noiseSlider = document.getElementById('noiseSlider');
  const scanlineSlider = document.getElementById('scanlineSlider');
  const rgbSlider = document.getElementById('rgbSlider');
  const jitterSlider = document.getElementById('jitterSlider');
  const bandingSlider = document.getElementById('bandingSlider');
  const bloomSlider = document.getElementById('bloomSlider');
  const vignetteSlider = document.getElementById('vignetteSlider');
  const ghostProtocolSlider = document.getElementById('ghostProtocolSlider');
  const randomSeedSlider = document.getElementById('randomSeedSlider');

  const suggestedEls = [
    document.getElementById('suggestedVideo'),
    document.getElementById('suggestedVideo3'),
    document.getElementById('suggestedVideo2'),
    document.getElementById('suggestedPlaylist'),
    document.getElementById('suggestedYoutube')
  ];

  const engine = window.GlitchEffectsR4.create(document.getElementById('glitchCanvas'));

  const DEFAULT_PRESETS = [
    {
      name: 'Signal Melt',
      state: { noise: 0.48, scanlines: 0.58, rgb: 0.34, jitter: 0.26, banding: 0.36, bloom: 0.18, vignette: 0.34, ghost: 1.0, seed: 0.20, aiWarp: false }
    },
    {
      name: 'VHS Crush',
      state: { noise: 0.28, scanlines: 0.75, rgb: 0.20, jitter: 0.38, banding: 0.62, bloom: 0.12, vignette: 0.40, ghost: 1.0, seed: 0.55, aiWarp: true }
    },
    {
      name: 'Neon Burn',
      state: { noise: 0.62, scanlines: 0.31, rgb: 0.50, jitter: 0.16, banding: 0.22, bloom: 0.46, vignette: 0.18, ghost: 1.0, seed: 0.83, aiWarp: false }
    }
  ];

  const state = {
    mode: 'init',
    playlistItems: [],
    activeIndex: -1,
    mediaUrl: null,
    embeddedArtworkUrl: null,
    artworkMap: new Map(),
    artworkUrls: new Set(),
    autoTimer: null,
    seedTimer: null,
    youtubePaused: false,
    aiWarp: false,
    presets: []
  };

  const PRESET_KEY = 'glitch_r4_presets_v1';

  function setStatus(text) {
    statusLine.textContent = text;
  }

  function setMode(next) {
    state.mode = next;
    body.classList.toggle('init-screen', next === 'init');
    body.classList.toggle('playback-active', next !== 'init');
    body.classList.toggle('local-active', next === 'local');
    body.classList.toggle('youtube-active', next === 'youtube');
  }

  function clearMediaUrl() {
    if (state.mediaUrl) {
      URL.revokeObjectURL(state.mediaUrl);
      state.mediaUrl = null;
    }
  }

  function clearEmbeddedArtwork() {
    if (state.embeddedArtworkUrl) {
      URL.revokeObjectURL(state.embeddedArtworkUrl);
      state.embeddedArtworkUrl = null;
    }
  }

  function setArtwork(url) {
    if (!url) {
      artworkLayer.style.backgroundImage = '';
      artworkLayer.classList.remove('active');
      return;
    }
    artworkLayer.style.backgroundImage = 'url("' + url + '")';
    artworkLayer.classList.add('active');
  }

  function stopYouTube() {
    ytPlayerFrame.src = 'about:blank';
    ytWarpShell.style.display = 'none';
    state.youtubePaused = false;
  }

  function stopLocal() {
    video.pause();
    video.removeAttribute('src');
    video.style.display = 'none';
    audioPlayer.pause();
    audioPlayer.removeAttribute('src');
    clearMediaUrl();
    clearEmbeddedArtwork();
  }

  function resetToInit() {
    stopLocal();
    stopYouTube();
    setArtwork(null);
    clearTimers();
    state.activeIndex = -1;
    renderPlaylist();
    setMode('init');
    setStatus('Paste YouTube link or load local MP3/MP4 files to begin.');
    playPauseBtn.textContent = 'Play';
  }

  function clearTimers() {
    if (state.autoTimer) {
      clearInterval(state.autoTimer);
      state.autoTimer = null;
    }
    if (state.seedTimer) {
      clearInterval(state.seedTimer);
      state.seedTimer = null;
    }
    autoGlitchBtn.textContent = 'Auto Glitch: OFF';
    continualRandomizeBtn.textContent = 'Continual Randomization: OFF';
  }

  function fileStem(name) {
    return (name || '').replace(/\.[^/.]+$/, '').trim().toLowerCase();
  }

  function isImage(file) {
    return /^image\//i.test(file.type) || /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name);
  }

  function isAudio(file) {
    return /^audio\//i.test(file.type) || /\.mp3$/i.test(file.name);
  }

  function isVideo(file) {
    return /^video\//i.test(file.type) || /\.mp4$/i.test(file.name);
  }

  function activeMedia() {
    if (state.mode !== 'local') return null;
    if (video.style.display !== 'none' && video.src) return video;
    if (audioPlayer.src) return audioPlayer;
    return null;
  }

  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return '00:00';
    const total = Math.floor(value);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updateTimeline() {
    const media = activeMedia();
    if (!media) {
      seekBar.value = '0';
      timeReadout.textContent = '00:00 / 00:00';
      if (state.mode !== 'youtube') playPauseBtn.textContent = 'Play';
      return;
    }

    const current = Number.isFinite(media.currentTime) ? media.currentTime : 0;
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    if (duration > 0) {
      seekBar.value = String(Math.floor((current / duration) * 1000));
    }
    timeReadout.textContent = formatTime(current) + ' / ' + formatTime(duration);
    playPauseBtn.textContent = media.paused ? 'Play' : 'Pause';
  }

  function parseSyncSafeInteger(bytes, offset) {
    return ((bytes[offset] & 0x7f) << 21)
      | ((bytes[offset + 1] & 0x7f) << 14)
      | ((bytes[offset + 2] & 0x7f) << 7)
      | (bytes[offset + 3] & 0x7f);
  }

  function parseUInt32(bytes, offset) {
    return (bytes[offset] << 24)
      | (bytes[offset + 1] << 16)
      | (bytes[offset + 2] << 8)
      | bytes[offset + 3];
  }

  function extractApic(bytes, version) {
    const tagSize = parseSyncSafeInteger(bytes, 6);
    let offset = 10;
    const maxOffset = Math.min(bytes.length, tagSize + 10);

    while (offset + 10 <= maxOffset) {
      const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
      if (!id.trim()) break;
      const frameSize = version === 4 ? parseSyncSafeInteger(bytes, offset + 4) : parseUInt32(bytes, offset + 4);
      if (!Number.isFinite(frameSize) || frameSize <= 0) break;
      const start = offset + 10;
      const end = start + frameSize;
      if (end > bytes.length) break;

      if (id === 'APIC') {
        const encoding = bytes[start];
        let i = start + 1;
        let mime = '';
        while (i < end && bytes[i] !== 0) {
          mime += String.fromCharCode(bytes[i]);
          i += 1;
        }
        i += 2;
        while (i < end && bytes[i] !== 0) i += 1;
        i += (encoding === 1 || encoding === 2) ? 2 : 1;
        if (i < end) {
          return { mime: mime || 'image/jpeg', data: bytes.slice(i, end) };
        }
      }

      offset = end;
    }

    return null;
  }

  async function extractEmbeddedArtwork(file) {
    try {
      const buffer = await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 10 || String.fromCharCode(bytes[0], bytes[1], bytes[2]) !== 'ID3') return null;
      const version = bytes[3];
      if (version < 2 || version > 4) return null;
      const frame = extractApic(bytes, version);
      if (!frame || !frame.data.length) return null;
      return URL.createObjectURL(new Blob([frame.data], { type: frame.mime }));
    } catch {
      return null;
    }
  }

  function preferredArtwork(file) {
    const exact = state.artworkMap.get(fileStem(file.name));
    if (exact) return exact;
    const first = state.artworkMap.values().next();
    return first.done ? null : first.value;
  }

  function renderPlaylist() {
    playlist.innerHTML = '';
    if (!state.playlistItems.length) {
      const li = document.createElement('li');
      li.textContent = 'No local media loaded yet.';
      playlist.appendChild(li);
      return;
    }

    state.playlistItems.forEach((entry, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = entry.file.name;
      if (idx === state.activeIndex) btn.classList.add('playing');
      btn.addEventListener('click', () => playAt(idx));
      li.appendChild(btn);
      playlist.appendChild(li);
    });
  }

  async function playAt(index) {
    if (index < 0 || index >= state.playlistItems.length) return;

    state.activeIndex = index;
    renderPlaylist();
    stopYouTube();
    stopLocal();

    const file = state.playlistItems[index].file;
    state.mediaUrl = URL.createObjectURL(file);

    if (isVideo(file)) {
      video.style.display = 'block';
      video.src = state.mediaUrl;
      video.play().catch(() => {});
      setArtwork(preferredArtwork(file));
      setStatus('Playing MP4: ' + file.name);
    } else {
      audioPlayer.src = state.mediaUrl;
      audioPlayer.play().catch(() => {});
      const embedded = await extractEmbeddedArtwork(file);
      if (embedded) {
        state.embeddedArtworkUrl = embedded;
        setArtwork(embedded);
      } else {
        setArtwork(preferredArtwork(file));
      }
      setStatus('Playing MP3: ' + file.name);
    }

    ytInput.value = file.name;
    setMode('local');
    playPauseBtn.textContent = 'Pause';
    updateTimeline();
  }

  function loadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    state.artworkMap.clear();
    state.artworkUrls.forEach((url) => URL.revokeObjectURL(url));
    state.artworkUrls.clear();
    state.playlistItems.length = 0;

    files.forEach((file) => {
      if (isImage(file)) {
        const url = URL.createObjectURL(file);
        state.artworkUrls.add(url);
        state.artworkMap.set(fileStem(file.name), url);
      } else if (isAudio(file) || isVideo(file)) {
        state.playlistItems.push({ file });
      }
    });

    renderPlaylist();

    if (!state.playlistItems.length) {
      setStatus('No MP3/MP4 files selected.');
      return;
    }

    playAt(0);
  }

  function nextTrack() {
    if (!state.playlistItems.length) return;
    playAt((state.activeIndex + 1) % state.playlistItems.length);
  }

  function prevTrack() {
    if (!state.playlistItems.length) return;
    playAt((state.activeIndex - 1 + state.playlistItems.length) % state.playlistItems.length);
  }

  function readPresetFromSliders() {
    return {
      noise: Number(noiseSlider.value),
      scanlines: Number(scanlineSlider.value),
      rgb: Number(rgbSlider.value),
      jitter: Number(jitterSlider.value),
      banding: Number(bandingSlider.value),
      bloom: Number(bloomSlider.value),
      vignette: Number(vignetteSlider.value),
      ghost: Number(ghostProtocolSlider.value),
      seed: Number(randomSeedSlider.value),
      aiWarp: state.aiWarp
    };
  }

  function setSlidersFromPreset(effectState) {
    noiseSlider.value = String(effectState.noise ?? 0.35);
    scanlineSlider.value = String(effectState.scanlines ?? 0.45);
    rgbSlider.value = String(effectState.rgb ?? 0.22);
    jitterSlider.value = String(effectState.jitter ?? 0.18);
    bandingSlider.value = String(effectState.banding ?? 0.28);
    bloomSlider.value = String(effectState.bloom ?? 0.20);
    vignetteSlider.value = String(effectState.vignette ?? 0.24);
    ghostProtocolSlider.value = String(effectState.ghost ?? 1);
    randomSeedSlider.value = String(effectState.seed ?? 0);
    state.aiWarp = Boolean(effectState.aiWarp);

    effectsWrapper.classList.toggle('ai-warp', state.aiWarp);
    aiWarpBtn.textContent = 'AI Video Warp: ' + (state.aiWarp ? 'ON' : 'OFF');

    syncEffectsFromSliders();
  }

  function syncEffectsFromSliders() {
    engine.setAll({
      noise: noiseSlider.value,
      scanlines: scanlineSlider.value,
      rgb: rgbSlider.value,
      jitter: jitterSlider.value,
      banding: bandingSlider.value,
      bloom: bloomSlider.value,
      vignette: vignetteSlider.value,
      ghost: ghostProtocolSlider.value,
      seed: randomSeedSlider.value
    });

    if (ghostProtocolBtn.textContent.endsWith('ON')) {
      artworkLayer.style.opacity = ghostProtocolSlider.value;
    }
  }

  function savePresets() {
    localStorage.setItem(PRESET_KEY, JSON.stringify(state.presets));
  }

  function loadPresets() {
    try {
      const raw = localStorage.getItem(PRESET_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed) && parsed.length) {
        state.presets = parsed;
      } else {
        state.presets = DEFAULT_PRESETS.map((p) => ({ name: p.name, state: { ...p.state } }));
      }
    } catch {
      state.presets = DEFAULT_PRESETS.map((p) => ({ name: p.name, state: { ...p.state } }));
    }
  }

  function refreshPresetChooser(selected) {
    presetSelect.innerHTML = '';
    state.presets.forEach((preset) => {
      const option = document.createElement('option');
      option.value = preset.name;
      option.textContent = preset.name;
      presetSelect.appendChild(option);
    });

    if (selected) {
      presetSelect.value = selected;
      currentPresetDisplay.textContent = selected;
    } else if (state.presets.length) {
      presetSelect.value = state.presets[0].name;
      currentPresetDisplay.textContent = state.presets[0].name;
    } else {
      currentPresetDisplay.textContent = '[DEBUG TEXT]';
    }
  }

  function presetIndexByName(name) {
    return state.presets.findIndex((p) => p.name === name);
  }

  function applyPreset(name) {
    const idx = presetIndexByName(name);
    if (idx < 0) return;
    setSlidersFromPreset(state.presets[idx].state);
    currentPresetDisplay.textContent = state.presets[idx].name;
    presetSelect.value = state.presets[idx].name;
    setStatus('Preset loaded: ' + state.presets[idx].name);
  }

  function parseYoutubeTarget(raw) {
    const text = (raw || '').trim();
    if (!text) return null;

    let url;
    try {
      url = new URL(text);
    } catch {
      try {
        url = new URL('https://' + text);
      } catch {
        return null;
      }
    }

    const host = url.hostname.toLowerCase();
    const list = url.searchParams.get('list') || '';
    const tRaw = url.searchParams.get('t') || url.searchParams.get('start') || '';
    let videoId = '';

    if (host.includes('youtu.be')) {
      videoId = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host.includes('youtube.com')) {
      if (url.pathname === '/watch') videoId = url.searchParams.get('v') || '';
      else if (url.pathname.startsWith('/embed/')) videoId = url.pathname.split('/')[2] || '';
      else if (url.pathname.startsWith('/shorts/')) videoId = url.pathname.split('/')[2] || '';
    }

    if (!videoId && !list) return null;

    let seconds = 0;
    if (/^\d+$/.test(tRaw)) {
      seconds = Number(tRaw);
    } else {
      const h = tRaw.match(/(\d+)h/);
      const m = tRaw.match(/(\d+)m/);
      const s = tRaw.match(/(\d+)s/);
      if (h) seconds += Number(h[1]) * 3600;
      if (m) seconds += Number(m[1]) * 60;
      if (s) seconds += Number(s[1]);
    }

    return { videoId, list, seconds, original: text };
  }

  function buildYoutubeEmbedUrl(target) {
    const params = new URLSearchParams();
    params.set('autoplay', '1');
    params.set('enablejsapi', '1');
    params.set('playsinline', '1');
    params.set('modestbranding', '1');
    params.set('rel', '0');
    if (target.seconds > 0) params.set('start', String(target.seconds));

    if (target.videoId) {
      if (target.list) params.set('list', target.list);
      return 'https://www.youtube.com/embed/' + target.videoId + '?' + params.toString();
    }

    params.set('list', target.list);
    return 'https://www.youtube.com/embed/videoseries?' + params.toString();
  }

  function sendYoutubeCommand(func, args = []) {
    if (!ytPlayerFrame.contentWindow) return;
    ytPlayerFrame.contentWindow.postMessage(JSON.stringify({
      event: 'command',
      func,
      args
    }), '*');
  }

  function playYouTubeFromInput(raw) {
    const target = parseYoutubeTarget(raw);
    if (!target) return false;

    stopLocal();
    setArtwork(null);

    ytPlayerFrame.src = buildYoutubeEmbedUrl(target);
    ytWarpShell.style.display = 'block';

    setMode('youtube');
    ytInput.value = target.original;
    playPauseBtn.textContent = 'Pause';
    setStatus('Playing YouTube link');
    return true;
  }

  openFileBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', (event) => {
    loadFiles(event.target.files);
  });

  startBtn.addEventListener('click', () => {
    const typed = (ytInput.value || '').trim();
    if (playYouTubeFromInput(typed)) return;

    if (state.playlistItems.length) {
      playAt(0);
      return;
    }

    setStatus('Paste valid YouTube link or load local MP3/MP4 files.');
  });

  wiredBtn.addEventListener('click', () => {
    resetToInit();
  });

  suggestedEls.forEach((el) => {
    if (!el) return;
    el.addEventListener('click', () => {
      const text = el.textContent || '';
      const start = text.indexOf('http');
      if (start < 0) return;
      const url = text.slice(start).trim();
      ytInput.value = url;
      playYouTubeFromInput(url);
    });
  });

  prevBtn.addEventListener('click', prevTrack);
  nextBtn.addEventListener('click', nextTrack);

  playPauseBtn.addEventListener('click', () => {
    if (state.mode === 'youtube') {
      if (state.youtubePaused) {
        sendYoutubeCommand('playVideo');
        state.youtubePaused = false;
        playPauseBtn.textContent = 'Pause';
      } else {
        sendYoutubeCommand('pauseVideo');
        state.youtubePaused = true;
        playPauseBtn.textContent = 'Play';
      }
      return;
    }

    const media = activeMedia();
    if (!media) return;
    if (media.paused) media.play().catch(() => {});
    else media.pause();
    updateTimeline();
  });

  muteBtn.addEventListener('click', () => {
    if (state.mode === 'youtube') {
      sendYoutubeCommand('mute');
      return;
    }

    const media = activeMedia();
    if (!media) return;
    media.muted = !media.muted;
  });

  seekBar.addEventListener('input', () => {
    const media = activeMedia();
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime = (Number(seekBar.value) / 1000) * media.duration;
    updateTimeline();
  });

  volumeBar.addEventListener('input', () => {
    const media = activeMedia();
    if (!media) return;
    media.volume = Math.max(0, Math.min(1, Number(volumeBar.value) / 100));
    media.muted = media.volume === 0;
  });

  randomizeBtn.addEventListener('click', () => {
    engine.randomize();
    const fx = engine.getState();
    noiseSlider.value = fx.noise.toFixed(2);
    scanlineSlider.value = fx.scanlines.toFixed(2);
    rgbSlider.value = fx.rgb.toFixed(2);
    jitterSlider.value = fx.jitter.toFixed(2);
    bandingSlider.value = fx.banding.toFixed(2);
    bloomSlider.value = fx.bloom.toFixed(2);
    vignetteSlider.value = fx.vignette.toFixed(2);
    randomSeedSlider.value = fx.seed.toFixed(3);
    syncEffectsFromSliders();
  });

  autoGlitchBtn.addEventListener('click', () => {
    if (state.autoTimer) {
      clearInterval(state.autoTimer);
      state.autoTimer = null;
      autoGlitchBtn.textContent = 'Auto Glitch: OFF';
      return;
    }

    state.autoTimer = setInterval(() => {
      engine.randomize();
      const fx = engine.getState();
      noiseSlider.value = fx.noise.toFixed(2);
      scanlineSlider.value = fx.scanlines.toFixed(2);
      rgbSlider.value = fx.rgb.toFixed(2);
      jitterSlider.value = fx.jitter.toFixed(2);
      bandingSlider.value = fx.banding.toFixed(2);
      bloomSlider.value = fx.bloom.toFixed(2);
      vignetteSlider.value = fx.vignette.toFixed(2);
      randomSeedSlider.value = fx.seed.toFixed(3);
      syncEffectsFromSliders();
    }, 1600);

    autoGlitchBtn.textContent = 'Auto Glitch: ON';
  });

  continualRandomizeBtn.addEventListener('click', () => {
    if (state.seedTimer) {
      clearInterval(state.seedTimer);
      state.seedTimer = null;
      continualRandomizeBtn.textContent = 'Continual Randomization: OFF';
      return;
    }

    state.seedTimer = setInterval(() => {
      randomSeedSlider.value = String(Math.random().toFixed(3));
      syncEffectsFromSliders();
    }, 210);

    continualRandomizeBtn.textContent = 'Continual Randomization: ON';
  });

  aiWarpBtn.addEventListener('click', () => {
    state.aiWarp = !state.aiWarp;
    effectsWrapper.classList.toggle('ai-warp', state.aiWarp);
    aiWarpBtn.textContent = 'AI Video Warp: ' + (state.aiWarp ? 'ON' : 'OFF');
  });

  ghostProtocolBtn.addEventListener('click', () => {
    const enable = ghostProtocolBtn.textContent.endsWith('OFF');
    ghostProtocolBtn.textContent = 'GHOST PROTOCOL: ' + (enable ? 'ON' : 'OFF');
    artworkLayer.style.opacity = enable ? ghostProtocolSlider.value : '1';
  });

  [
    noiseSlider,
    scanlineSlider,
    rgbSlider,
    jitterSlider,
    bandingSlider,
    bloomSlider,
    vignetteSlider,
    ghostProtocolSlider,
    randomSeedSlider
  ].forEach((slider) => {
    slider.addEventListener('input', syncEffectsFromSliders);
  });

  presetToggleBtn.addEventListener('click', () => {
    presetContainer.classList.toggle('open');
  });

  presetSaveBtn.addEventListener('click', () => {
    const name = (presetNameInput.value || '').trim() || ('Preset ' + (state.presets.length + 1));
    const idx = presetIndexByName(name);
    const payload = { name, state: readPresetFromSliders() };
    if (idx >= 0) state.presets[idx] = payload;
    else state.presets.push(payload);
    savePresets();
    refreshPresetChooser(name);
    setStatus('Saved preset: ' + name);
  });

  presetDeleteBtn.addEventListener('click', () => {
    const target = presetSelect.value;
    const idx = presetIndexByName(target);
    if (idx < 0) return;
    state.presets.splice(idx, 1);
    savePresets();
    refreshPresetChooser();
    setStatus('Deleted preset: ' + target);
  });

  presetDeleteAllBtn.addEventListener('click', () => {
    state.presets = DEFAULT_PRESETS.map((p) => ({ name: p.name, state: { ...p.state } }));
    savePresets();
    refreshPresetChooser();
    applyPreset(state.presets[0].name);
    setStatus('Presets reset to defaults.');
  });

  presetSelect.addEventListener('change', () => {
    applyPreset(presetSelect.value);
  });

  presetPrevBtn.addEventListener('click', () => {
    if (!state.presets.length) return;
    const current = Math.max(0, presetIndexByName(presetSelect.value));
    const next = (current - 1 + state.presets.length) % state.presets.length;
    applyPreset(state.presets[next].name);
  });

  presetNextBtn.addEventListener('click', () => {
    if (!state.presets.length) return;
    const current = Math.max(0, presetIndexByName(presetSelect.value));
    const next = (current + 1) % state.presets.length;
    applyPreset(state.presets[next].name);
  });

  [video, audioPlayer].forEach((media) => {
    media.addEventListener('timeupdate', updateTimeline);
    media.addEventListener('play', updateTimeline);
    media.addEventListener('pause', updateTimeline);
    media.addEventListener('loadedmetadata', updateTimeline);
    media.addEventListener('ended', nextTrack);
    media.addEventListener('volumechange', updateTimeline);
  });

  window.addEventListener('dragover', (event) => {
    event.preventDefault();
  });

  window.addEventListener('drop', (event) => {
    event.preventDefault();
    loadFiles(event.dataTransfer.files);
  });

  window.addEventListener('keydown', (event) => {
    if (state.mode !== 'local') return;
    const media = activeMedia();
    if (!media) return;

    if (event.code === 'Space') {
      event.preventDefault();
      if (media.paused) media.play().catch(() => {});
      else media.pause();
    } else if (event.key === 'ArrowRight') {
      media.currentTime = Math.min(media.duration || media.currentTime + 5, media.currentTime + 5);
    } else if (event.key === 'ArrowLeft') {
      media.currentTime = Math.max(0, media.currentTime - 5);
    }

    updateTimeline();
  });

  window.addEventListener('beforeunload', () => {
    stopLocal();
    stopYouTube();
    clearTimers();
    state.artworkUrls.forEach((url) => URL.revokeObjectURL(url));
    state.artworkUrls.clear();
    state.artworkMap.clear();
    engine.destroy();
  });

  loadPresets();
  refreshPresetChooser();
  if (state.presets.length) {
    applyPreset(state.presets[0].name);
  } else {
    syncEffectsFromSliders();
  }

  renderPlaylist();
  setMode('init');
  setStatus('Paste YouTube link or load local MP3/MP4 files to begin.');
})();

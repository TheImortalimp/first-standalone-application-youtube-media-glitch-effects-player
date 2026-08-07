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

  const toggleUiBtn = document.getElementById('toggle-ui-btn');

  const ghostProtocolSlider = document.getElementById('ghostProtocolSlider');
  const randomSeedSlider = document.getElementById('randomSeedSlider');
  const noiseSlider = document.getElementById('noiseSlider');
  const scanlineSlider = document.getElementById('scanlineSlider');
  const rgbSlider = document.getElementById('rgbSlider');
  const jitterSlider = document.getElementById('jitterSlider');

  const prevBtn = document.getElementById('prevBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const nextBtn = document.getElementById('nextBtn');
  const muteBtn = document.getElementById('muteBtn');
  const seekBar = document.getElementById('seekBar');
  const volumeBar = document.getElementById('volumeBar');
  const timeReadout = document.getElementById('timeReadout');
  const playlist = document.getElementById('playlist');

  const overlay = window.GlitchOverlay.create(document.getElementById('glitchCanvas'));

  const artworkByStem = new Map();
  const artworkUrls = new Set();
  const playlistItems = [];

  const state = {
    activeSource: 'none',
    activeIndex: -1,
    currentMediaUrl: null,
    embeddedArtworkUrl: null,
    autoGlitchTimer: null,
    continualRandomTimer: null,
    aiWarp: false,
    youtubePaused: false
  };

  const presetStorageKey = 'glitch_local_presets_v2';
  let presets = [];

  function setStatus(text) {
    statusLine.textContent = text;
  }

  function setPlaybackState(kind) {
    state.activeSource = kind;
    body.classList.toggle('playback-active', kind !== 'none');
    body.classList.toggle('local-active', kind === 'local');
    body.classList.toggle('youtube-active', kind === 'youtube');
    body.classList.toggle('init-screen', kind === 'none');
  }

  function safeNameWithoutExt(fileName) {
    return (fileName || '').replace(/\.[^/.]+$/, '').trim().toLowerCase();
  }

  function isImage(file) {
    return /^image\//i.test(file?.type || '') || /\.(jpg|jpeg|png|webp|gif)$/i.test(file?.name || '');
  }

  function isAudio(file) {
    return /^audio\//i.test(file?.type || '') || /\.mp3$/i.test(file?.name || '');
  }

  function isVideo(file) {
    return /^video\//i.test(file?.type || '') || /\.mp4$/i.test(file?.name || '');
  }

  function activeLocalPlayer() {
    if (video.style.display !== 'none' && video.src) return video;
    if (audioPlayer.src) return audioPlayer;
    return null;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
    const total = Math.floor(seconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function clearCurrentMediaUrl() {
    if (state.currentMediaUrl) {
      URL.revokeObjectURL(state.currentMediaUrl);
      state.currentMediaUrl = null;
    }
  }

  function clearEmbeddedArtworkUrl() {
    if (state.embeddedArtworkUrl) {
      URL.revokeObjectURL(state.embeddedArtworkUrl);
      state.embeddedArtworkUrl = null;
    }
  }

  function clearArtworkLibrary() {
    artworkByStem.clear();
    artworkUrls.forEach((url) => URL.revokeObjectURL(url));
    artworkUrls.clear();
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

      const dataStart = offset + 10;
      const dataEnd = dataStart + frameSize;
      if (dataEnd > bytes.length) break;

      if (id === 'APIC') {
        const encoding = bytes[dataStart];
        let i = dataStart + 1;
        let mime = '';
        while (i < dataEnd && bytes[i] !== 0) {
          mime += String.fromCharCode(bytes[i]);
          i += 1;
        }
        i += 2;
        while (i < dataEnd && bytes[i] !== 0) i += 1;
        i += (encoding === 1 || encoding === 2) ? 2 : 1;
        if (i < dataEnd) {
          return { mime: mime || 'image/jpeg', bytes: bytes.slice(i, dataEnd) };
        }
      }

      offset = dataEnd;
    }

    return null;
  }

  async function extractEmbeddedArtwork(mp3File) {
    try {
      const chunk = await mp3File.slice(0, Math.min(mp3File.size, 1024 * 1024)).arrayBuffer();
      const bytes = new Uint8Array(chunk);
      if (bytes.length < 10 || String.fromCharCode(bytes[0], bytes[1], bytes[2]) !== 'ID3') return null;
      const version = bytes[3];
      if (version < 2 || version > 4) return null;
      const frame = extractApic(bytes, version);
      if (!frame || !frame.bytes.length) return null;
      return URL.createObjectURL(new Blob([frame.bytes], { type: frame.mime }));
    } catch {
      return null;
    }
  }

  function updateLocalTimeline() {
    const media = activeLocalPlayer();
    if (!media) {
      seekBar.value = '0';
      timeReadout.textContent = '00:00 / 00:00';
      playPauseBtn.textContent = 'Play';
      muteBtn.textContent = 'Mute';
      return;
    }

    const currentTime = Number.isFinite(media.currentTime) ? media.currentTime : 0;
    const duration = Number.isFinite(media.duration) ? media.duration : 0;

    if (duration > 0) {
      seekBar.value = String(Math.floor((currentTime / duration) * 1000));
    }

    timeReadout.textContent = formatTime(currentTime) + ' / ' + formatTime(duration);
    playPauseBtn.textContent = media.paused ? 'Play' : 'Pause';
    muteBtn.textContent = media.muted ? 'Unmute' : 'Mute';
  }

  function renderPlaylist() {
    playlist.innerHTML = '';
    if (!playlistItems.length) {
      const li = document.createElement('li');
      li.textContent = 'No media loaded';
      playlist.appendChild(li);
      return;
    }

    playlistItems.forEach((entry, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = entry.file.name;
      if (idx === state.activeIndex) btn.classList.add('playing');
      btn.addEventListener('click', () => playIndex(idx));
      li.appendChild(btn);
      playlist.appendChild(li);
    });
  }

  function preferredArtwork(file) {
    const exact = artworkByStem.get(safeNameWithoutExt(file.name));
    if (exact) return exact;
    const first = artworkByStem.values().next();
    return first.done ? null : first.value;
  }

  function stopYoutubePlayback() {
    ytPlayerFrame.src = 'about:blank';
    ytWarpShell.style.display = 'none';
    state.youtubePaused = false;
  }

  function stopLocalPlayback() {
    video.pause();
    video.removeAttribute('src');
    video.style.display = 'none';

    audioPlayer.pause();
    audioPlayer.removeAttribute('src');

    clearCurrentMediaUrl();
    clearEmbeddedArtworkUrl();
    updateLocalTimeline();
  }

  function secondsFromQueryTime(raw) {
    if (!raw) return 0;
    if (/^\d+$/.test(raw)) return Number(raw);
    let total = 0;
    const h = raw.match(/(\d+)h/);
    const m = raw.match(/(\d+)m/);
    const s = raw.match(/(\d+)s/);
    if (h) total += Number(h[1]) * 3600;
    if (m) total += Number(m[1]) * 60;
    if (s) total += Number(s[1]);
    return total;
  }

  function extractYoutubeTarget(rawInput) {
    const text = (rawInput || '').trim();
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
    const listId = url.searchParams.get('list') || '';
    const start = secondsFromQueryTime(url.searchParams.get('t') || url.searchParams.get('start') || '');
    let videoId = '';

    if (host.includes('youtu.be')) {
      videoId = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host.includes('youtube.com')) {
      if (url.pathname === '/watch') {
        videoId = url.searchParams.get('v') || '';
      } else if (url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.split('/')[2] || '';
      } else if (url.pathname.startsWith('/shorts/')) {
        videoId = url.pathname.split('/')[2] || '';
      }
    }

    if (!videoId && !listId) return null;
    return { videoId, listId, start };
  }

  function buildYoutubeEmbedUrl(target) {
    const params = new URLSearchParams();
    params.set('autoplay', '1');
    params.set('enablejsapi', '1');
    params.set('rel', '0');
    params.set('modestbranding', '1');
    params.set('playsinline', '1');

    if (target.start > 0) params.set('start', String(target.start));

    if (target.videoId) {
      if (target.listId) params.set('list', target.listId);
      return 'https://www.youtube.com/embed/' + target.videoId + '?' + params.toString();
    }

    params.set('list', target.listId);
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

  function startYoutubePlayback(inputUrl) {
    const target = extractYoutubeTarget(inputUrl);
    if (!target) return false;

    stopLocalPlayback();

    const embedUrl = buildYoutubeEmbedUrl(target);
    ytPlayerFrame.src = embedUrl;
    ytWarpShell.style.display = 'block';

    setArtwork(null);
    setPlaybackState('youtube');
    ytInput.value = inputUrl;
    playPauseBtn.textContent = 'Pause';
    setStatus('Playing YouTube link');
    return true;
  }

  function resetEffectsToggles() {
    if (state.autoGlitchTimer) {
      clearInterval(state.autoGlitchTimer);
      state.autoGlitchTimer = null;
    }
    if (state.continualRandomTimer) {
      clearInterval(state.continualRandomTimer);
      state.continualRandomTimer = null;
    }

    autoGlitchBtn.textContent = 'Auto Glitch: OFF';
    continualRandomizeBtn.textContent = 'Continual Randomization: OFF';
    ghostProtocolBtn.textContent = 'GHOST PROTOCOL: OFF';
    state.aiWarp = false;
    effectsWrapper.classList.remove('ai-warp');
    aiWarpBtn.textContent = 'AI Video Warp: OFF';
    artworkLayer.style.opacity = '1';
  }

  function returnToInitScreen() {
    stopLocalPlayback();
    stopYoutubePlayback();
    setArtwork(null);
    resetEffectsToggles();
    state.activeIndex = -1;
    renderPlaylist();
    setPlaybackState('none');
    setStatus('Paste YouTube link or load local MP3/MP4 files to begin.');
    ytInput.focus();
  }

  async function playIndex(index) {
    if (index < 0 || index >= playlistItems.length) return;

    state.activeIndex = index;
    renderPlaylist();

    const file = playlistItems[index].file;
    stopYoutubePlayback();
    stopLocalPlayback();

    state.currentMediaUrl = URL.createObjectURL(file);
    ytInput.value = file.name;

    overlay.set(noiseSlider.value, scanlineSlider.value, rgbSlider.value, jitterSlider.value);
    overlay.setSeed(randomSeedSlider.value);

    if (isVideo(file)) {
      video.style.display = 'block';
      video.src = state.currentMediaUrl;
      video.play().catch(() => {});
      setArtwork(preferredArtwork(file));
      setStatus('Playing MP4: ' + file.name);
    } else {
      audioPlayer.src = state.currentMediaUrl;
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

    setPlaybackState('local');
    updateLocalTimeline();
  }

  function loadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    clearArtworkLibrary();
    playlistItems.length = 0;

    files.forEach((file) => {
      if (isImage(file)) {
        const imgUrl = URL.createObjectURL(file);
        artworkUrls.add(imgUrl);
        artworkByStem.set(safeNameWithoutExt(file.name), imgUrl);
        return;
      }

      if (isAudio(file) || isVideo(file)) {
        playlistItems.push({ file });
      }
    });

    renderPlaylist();

    if (!playlistItems.length) {
      setStatus('No MP3/MP4 files selected.');
      return;
    }

    playIndex(0);
  }

  function nextTrack() {
    if (!playlistItems.length) return;
    playIndex((state.activeIndex + 1) % playlistItems.length);
  }

  function prevTrack() {
    if (!playlistItems.length) return;
    playIndex((state.activeIndex - 1 + playlistItems.length) % playlistItems.length);
  }

  function currentPresetState() {
    return {
      noise: Number(noiseSlider.value),
      scanlines: Number(scanlineSlider.value),
      rgb: Number(rgbSlider.value),
      jitter: Number(jitterSlider.value),
      seed: Number(randomSeedSlider.value),
      ghost: Number(ghostProtocolSlider.value),
      aiWarp: state.aiWarp
    };
  }

  function applyPresetState(stateIn) {
    noiseSlider.value = String(stateIn.noise ?? 0.35);
    scanlineSlider.value = String(stateIn.scanlines ?? 0.45);
    rgbSlider.value = String(stateIn.rgb ?? 0.22);
    jitterSlider.value = String(stateIn.jitter ?? 0.18);
    randomSeedSlider.value = String(stateIn.seed ?? 0);
    ghostProtocolSlider.value = String(stateIn.ghost ?? 1);
    state.aiWarp = Boolean(stateIn.aiWarp);

    overlay.set(noiseSlider.value, scanlineSlider.value, rgbSlider.value, jitterSlider.value);
    overlay.setSeed(randomSeedSlider.value);

    effectsWrapper.classList.toggle('ai-warp', state.aiWarp);
    aiWarpBtn.textContent = 'AI Video Warp: ' + (state.aiWarp ? 'ON' : 'OFF');
  }

  function loadPresets() {
    try {
      const raw = localStorage.getItem(presetStorageKey);
      presets = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(presets)) presets = [];
    } catch {
      presets = [];
    }
  }

  function savePresets() {
    localStorage.setItem(presetStorageKey, JSON.stringify(presets));
  }

  function refreshPresetUi(selectedName) {
    presetSelect.innerHTML = '';
    presets.forEach((preset) => {
      const opt = document.createElement('option');
      opt.value = preset.name;
      opt.textContent = preset.name;
      presetSelect.appendChild(opt);
    });

    if (selectedName) {
      presetSelect.value = selectedName;
      currentPresetDisplay.textContent = selectedName;
      return;
    }

    if (presets.length) {
      presetSelect.value = presets[0].name;
      currentPresetDisplay.textContent = presets[0].name;
      return;
    }

    currentPresetDisplay.textContent = '[DEBUG TEXT]';
  }

  function presetIndex(name) {
    return presets.findIndex((p) => p.name === name);
  }

  function applyPresetByName(name) {
    const idx = presetIndex(name);
    if (idx < 0) return;
    applyPresetState(presets[idx].state);
    currentPresetDisplay.textContent = presets[idx].name;
    presetSelect.value = presets[idx].name;
  }

  function setupUiHoverBehavior() {
    const controls = [
      document.getElementById('preset-toggle-btn'),
      document.getElementById('preset-dropdown-container'),
      document.getElementById('ui-toggle-tab'),
      document.getElementById('ytInput'),
      document.getElementById('startBtn'),
      document.getElementById('openFileBtn'),
      document.getElementById('randomizeBtn'),
      document.getElementById('autoGlitchBtn'),
      document.getElementById('continualRandomizeBtn'),
      document.getElementById('aiWarpBtn'),
      document.getElementById('ghostProtocolBtn'),
      document.getElementById('sliderContainer'),
      document.getElementById('transportBar'),
      document.getElementById('playlistDock'),
      document.getElementById('statusLine'),
      document.getElementById('wired-btn')
    ];

    controls.forEach((el) => {
      if (!el) return;
      el.addEventListener('mouseenter', () => body.classList.add('ui-controls-hover'));
      el.addEventListener('mouseleave', () => body.classList.remove('ui-controls-hover'));
    });

    body.classList.add('ui-controls-hover');
  }

  openFileBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', (event) => loadFiles(event.target.files));

  startBtn.addEventListener('click', () => {
    const typed = (ytInput.value || '').trim();
    if (typed && extractYoutubeTarget(typed)) {
      startYoutubePlayback(typed);
      return;
    }

    if (state.activeSource === 'local') {
      const media = activeLocalPlayer();
      if (media) {
        media.play().catch(() => {});
        return;
      }
    }

    if (playlistItems.length) {
      playIndex(0);
      return;
    }

    setStatus('Paste YouTube link or load local MP3/MP4 files first.');
  });

  wiredBtn.addEventListener('click', () => {
    returnToInitScreen();
  });

  function suggestedTextToUrl(text) {
    const i = text.indexOf('http');
    if (i < 0) return '';
    return text.slice(i).trim();
  }

  [
    document.getElementById('suggestedVideo'),
    document.getElementById('suggestedVideo2'),
    document.getElementById('suggestedVideo3'),
    document.getElementById('suggestedPlaylist'),
    document.getElementById('suggestedYoutube')
  ].forEach((el) => {
    if (!el) return;
    el.addEventListener('click', () => {
      const url = suggestedTextToUrl(el.textContent || '');
      if (!url) return;
      ytInput.value = url;
      startYoutubePlayback(url);
    });
  });

  prevBtn.addEventListener('click', prevTrack);
  nextBtn.addEventListener('click', nextTrack);

  playPauseBtn.addEventListener('click', () => {
    if (state.activeSource === 'youtube') {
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

    const media = activeLocalPlayer();
    if (!media) return;
    if (media.paused) media.play().catch(() => {});
    else media.pause();
    updateLocalTimeline();
  });

  muteBtn.addEventListener('click', () => {
    if (state.activeSource === 'youtube') {
      sendYoutubeCommand('mute');
      return;
    }

    const media = activeLocalPlayer();
    if (!media) return;
    media.muted = !media.muted;
    updateLocalTimeline();
  });

  seekBar.addEventListener('input', () => {
    const media = activeLocalPlayer();
    if (!media || !Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime = (Number(seekBar.value) / 1000) * media.duration;
    updateLocalTimeline();
  });

  volumeBar.addEventListener('input', () => {
    const media = activeLocalPlayer();
    if (!media) return;
    media.volume = Math.max(0, Math.min(1, Number(volumeBar.value) / 100));
    media.muted = media.volume === 0;
    updateLocalTimeline();
  });

  randomizeBtn.addEventListener('click', () => {
    overlay.randomize();
    const fx = overlay.get();
    noiseSlider.value = fx.noise.toFixed(2);
    scanlineSlider.value = fx.scanlines.toFixed(2);
    rgbSlider.value = fx.rgb.toFixed(2);
    jitterSlider.value = fx.jitter.toFixed(2);
    randomSeedSlider.value = fx.seed.toFixed(2);
  });

  autoGlitchBtn.addEventListener('click', () => {
    if (state.autoGlitchTimer) {
      clearInterval(state.autoGlitchTimer);
      state.autoGlitchTimer = null;
      autoGlitchBtn.textContent = 'Auto Glitch: OFF';
      return;
    }

    state.autoGlitchTimer = setInterval(() => {
      overlay.randomize();
      const fx = overlay.get();
      noiseSlider.value = fx.noise.toFixed(2);
      scanlineSlider.value = fx.scanlines.toFixed(2);
      rgbSlider.value = fx.rgb.toFixed(2);
      jitterSlider.value = fx.jitter.toFixed(2);
      randomSeedSlider.value = fx.seed.toFixed(2);
    }, 1600);

    autoGlitchBtn.textContent = 'Auto Glitch: ON';
  });

  continualRandomizeBtn.addEventListener('click', () => {
    if (state.continualRandomTimer) {
      clearInterval(state.continualRandomTimer);
      state.continualRandomTimer = null;
      continualRandomizeBtn.textContent = 'Continual Randomization: OFF';
      return;
    }

    state.continualRandomTimer = setInterval(() => {
      randomSeedSlider.value = String(Math.random().toFixed(3));
      overlay.setSeed(randomSeedSlider.value);
    }, 240);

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

  [noiseSlider, scanlineSlider, rgbSlider, jitterSlider].forEach((slider) => {
    slider.addEventListener('input', () => {
      overlay.set(noiseSlider.value, scanlineSlider.value, rgbSlider.value, jitterSlider.value);
    });
  });

  randomSeedSlider.addEventListener('input', () => {
    overlay.setSeed(randomSeedSlider.value);
  });

  ghostProtocolSlider.addEventListener('input', () => {
    if (ghostProtocolBtn.textContent.endsWith('ON')) {
      artworkLayer.style.opacity = ghostProtocolSlider.value;
    }
  });

  presetToggleBtn.addEventListener('click', () => {
    presetContainer.classList.toggle('open');
  });

  presetSaveBtn.addEventListener('click', () => {
    const name = (presetNameInput.value || '').trim() || ('Preset ' + (presets.length + 1));
    const idx = presetIndex(name);
    const payload = { name, state: currentPresetState() };
    if (idx >= 0) presets[idx] = payload;
    else presets.push(payload);
    savePresets();
    refreshPresetUi(name);
    setStatus('Saved preset: ' + name);
  });

  presetDeleteBtn.addEventListener('click', () => {
    const name = presetSelect.value;
    const idx = presetIndex(name);
    if (idx < 0) return;
    presets.splice(idx, 1);
    savePresets();
    refreshPresetUi();
    setStatus('Deleted preset: ' + name);
  });

  presetDeleteAllBtn.addEventListener('click', () => {
    presets = [];
    savePresets();
    refreshPresetUi();
    setStatus('Deleted all presets.');
  });

  presetSelect.addEventListener('change', () => {
    applyPresetByName(presetSelect.value);
  });

  presetPrevBtn.addEventListener('click', () => {
    if (!presets.length) return;
    const current = Math.max(0, presetIndex(presetSelect.value));
    const target = (current - 1 + presets.length) % presets.length;
    applyPresetByName(presets[target].name);
  });

  presetNextBtn.addEventListener('click', () => {
    if (!presets.length) return;
    const current = Math.max(0, presetIndex(presetSelect.value));
    const target = (current + 1) % presets.length;
    applyPresetByName(presets[target].name);
  });

  toggleUiBtn.addEventListener('click', () => {
    body.classList.toggle('hidden-ui');
    toggleUiBtn.textContent = body.classList.contains('hidden-ui') ? 'SHOW CONTROL U.I.' : 'HIDE CONTROL U.I.';
  });

  [video, audioPlayer].forEach((media) => {
    media.addEventListener('timeupdate', updateLocalTimeline);
    media.addEventListener('pause', updateLocalTimeline);
    media.addEventListener('play', updateLocalTimeline);
    media.addEventListener('loadedmetadata', updateLocalTimeline);
    media.addEventListener('ended', nextTrack);
    media.addEventListener('volumechange', updateLocalTimeline);
  });

  window.addEventListener('keydown', (event) => {
    if (state.activeSource !== 'local') return;
    const media = activeLocalPlayer();
    if (!media) return;

    if (event.code === 'Space') {
      event.preventDefault();
      if (media.paused) media.play().catch(() => {});
      else media.pause();
    } else if (event.key === 'ArrowRight') {
      media.currentTime = Math.min(media.duration || media.currentTime + 5, media.currentTime + 5);
    } else if (event.key === 'ArrowLeft') {
      media.currentTime = Math.max(0, media.currentTime - 5);
    } else if (event.key === 'ArrowUp') {
      media.volume = Math.min(1, media.volume + 0.05);
      volumeBar.value = String(Math.round(media.volume * 100));
    } else if (event.key === 'ArrowDown') {
      media.volume = Math.max(0, media.volume - 0.05);
      volumeBar.value = String(Math.round(media.volume * 100));
    }

    updateLocalTimeline();
  });

  window.addEventListener('dragover', (event) => {
    event.preventDefault();
  });

  window.addEventListener('drop', (event) => {
    event.preventDefault();
    loadFiles(event.dataTransfer.files);
  });

  window.addEventListener('beforeunload', () => {
    stopLocalPlayback();
    stopYoutubePlayback();
    clearArtworkLibrary();
    resetEffectsToggles();
    overlay.destroy();
  });

  setupUiHoverBehavior();
  loadPresets();
  refreshPresetUi();
  overlay.set(noiseSlider.value, scanlineSlider.value, rgbSlider.value, jitterSlider.value);
  overlay.setSeed(randomSeedSlider.value);
  renderPlaylist();
  setPlaybackState('none');
  body.classList.add('init-screen');
  setStatus('Paste YouTube link or load local MP3/MP4 files to begin.');
})();

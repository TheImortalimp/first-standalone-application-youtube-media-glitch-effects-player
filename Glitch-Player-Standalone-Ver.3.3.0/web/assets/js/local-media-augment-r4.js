(() => {
  function stem(name) {
    return (name || '').replace(/\.[^/.]+$/, '').trim().toLowerCase();
  }

  function isImage(file) {
    return /^image\//i.test(file?.type || '') || /\.(jpg|jpeg|png|webp|gif)$/i.test(file?.name || '');
  }

  function isVideo(file) {
    return /^video\//i.test(file?.type || '') || /\.mp4$/i.test(file?.name || '');
  }

  function isAudio(file) {
    return /^audio\//i.test(file?.type || '') || /\.mp3$/i.test(file?.name || '');
  }

  function getNativeFilePath(file) {
    const candidate = file && typeof file.path === 'string' ? file.path.trim() : '';
    return candidate ? candidate : null;
  }

  function getFileExt(fileName) {
    const match = /\.([^.]+)$/.exec(fileName || '');
    return match ? match[1].toLowerCase() : '';
  }

  function getFileNameFromPath(filePath) {
    const slashIndex = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
    return slashIndex >= 0 ? filePath.slice(slashIndex + 1) : filePath;
  }

  function getParentDirectory(filePath) {
    const slashIndex = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
    if (slashIndex < 1) return null;
    return filePath.slice(0, slashIndex);
  }

  function joinNativePath(dirPath, fileName) {
    if (!dirPath) return fileName;
    const separator = dirPath.includes('\\') ? '\\' : '/';
    if (dirPath.endsWith('\\') || dirPath.endsWith('/')) {
      return dirPath + fileName;
    }
    return dirPath + separator + fileName;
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

  function readTerminatedText(bytes, start, end, doubleNull) {
    let i = start;
    while (i < end) {
      if (doubleNull) {
        if (i + 1 < end && bytes[i] === 0 && bytes[i + 1] === 0) {
          return i + 2;
        }
        i += 1;
      } else {
        if (bytes[i] === 0) {
          return i + 1;
        }
        i += 1;
      }
    }
    return end;
  }

  function looksLikeImageData(data) {
    if (!data || data.length < 4) return false;
    if (data[0] === 0xff && data[1] === 0xd8) return true; // jpg
    if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return true; // png
    if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) return true; // gif
    if (data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46) return true; // webp/riff
    return false;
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
        if (i >= end) {
          offset = end;
          continue;
        }

        i += 1; // MIME null terminator
        if (i >= end) {
          offset = end;
          continue;
        }

        i += 1; // picture type
        if (i >= end) {
          offset = end;
          continue;
        }

        const descriptionIsUtf16 = encoding === 1 || encoding === 2;
        i = readTerminatedText(bytes, i, end, descriptionIsUtf16);
        if (i < end) {
          const data = bytes.slice(i, end);
          if (!looksLikeImageData(data)) {
            offset = end;
            continue;
          }

          return { mime: mime || 'image/jpeg', data };
        }
      }

      offset = end;
    }

    return null;
  }

  async function extractEmbeddedArtwork(file) {
    try {
      const buf = await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (bytes.length < 10 || String.fromCharCode(bytes[0], bytes[1], bytes[2]) !== 'ID3') return null;
      const version = bytes[3];
      if (version < 2 || version > 4) return null;
      const apic = extractApic(bytes, version);
      if (!apic || !apic.data.length) return null;
      return URL.createObjectURL(new Blob([apic.data], { type: apic.mime }));
    } catch {
      return null;
    }
  }

  async function isRenderableArtworkUrl(url) {
    if (!url) return false;
    return new Promise((resolve) => {
      const img = new Image();
      let settled = false;
      const done = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      const timer = setTimeout(() => done(false), 1800);
      img.onload = () => {
        clearTimeout(timer);
        done(Boolean(img.naturalWidth && img.naturalHeight));
      };
      img.onerror = () => {
        clearTimeout(timer);
        done(false);
      };
      img.src = url;
    });
  }

  const video = document.getElementById('video');
  const effectsWrapper = document.getElementById('effects-wrapper');
  const glitchCanvas = document.getElementById('glitchCanvas');
  const oldFileInput = document.getElementById('fileInput');
  const oldOpenButton = document.getElementById('openFileBtn');
  const wiredButton = document.getElementById('wired-btn');
  const status = document.getElementById('statusMessage') || document.getElementById('statusLine');

  if (!video || !effectsWrapper || !glitchCanvas || !oldFileInput || !oldOpenButton) return;

  // Replace nodes to remove legacy listeners that only handled local video.
  const fileInput = oldFileInput.cloneNode(false);
  fileInput.id = 'fileInput';
  fileInput.type = 'file';
  fileInput.accept = '.mp3,.mp4,.jpg,.jpeg,.png,.webp,image/*,audio/mpeg,video/mp4';
  fileInput.multiple = true;
  fileInput.title = 'Select local media files';
  oldFileInput.parentNode.replaceChild(fileInput, oldFileInput);

  const openButton = oldOpenButton.cloneNode(true);
  openButton.id = 'openFileBtn';
  openButton.textContent = 'Load Local Mp3/Mp4 File(s)';
  oldOpenButton.parentNode.replaceChild(openButton, oldOpenButton);

  function hideLocalOpenButton() {
    openButton.style.display = 'none';
  }

  function setAudioArtworkMode(enabled) {
    document.body.classList.toggle('audio-artwork-mode', Boolean(enabled));
  }

  function enforceAudioArtworkSurface() {
    video.style.display = 'none';
    const ytWarpShell = document.getElementById('ytWarpShell');
    if (ytWarpShell) {
      ytWarpShell.style.display = 'none';
    }
  }

  const nativeActivatePlaybackUi = typeof window.activatePlaybackUi === 'function'
    ? window.activatePlaybackUi.bind(window)
    : null;

  if (nativeActivatePlaybackUi) {
    window.activatePlaybackUi = function patchedActivatePlaybackUi(mode) {
      nativeActivatePlaybackUi(mode);
      if (mode !== 'local') {
        setAudioArtworkMode(false);
      } else if (document.body.classList.contains('audio-artwork-mode')) {
        enforceAudioArtworkSurface();
      }
      hideLocalOpenButton();
    };
  }

  let audio = document.getElementById('audioPlayer');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'audioPlayer';
    audio.style.display = 'none';
    document.body.appendChild(audio);
  }

  let artworkLayer = document.getElementById('artworkLayer');
  if (!artworkLayer) {
    artworkLayer = document.createElement('div');
    artworkLayer.id = 'artworkLayer';
    effectsWrapper.insertBefore(artworkLayer, video);
  }

  const state = {
    items: [],
    index: -1,
    mediaUrl: null,
    embeddedArtworkUrl: null,
    looseArtworkUrl: null,
    artworkMap: new Map(),
    artworkUrls: new Set()
  };

  function setStatus(message) {
    if (!status) return;
    status.textContent = message;
  }

  function cleanupMediaUrl() {
    if (state.mediaUrl && state.mediaUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.mediaUrl);
    }
    state.mediaUrl = null;
  }

  function cleanupEmbeddedArtwork() {
    if (state.embeddedArtworkUrl) {
      URL.revokeObjectURL(state.embeddedArtworkUrl);
      state.embeddedArtworkUrl = null;
    }
  }

  function cleanupLooseArtwork() {
    if (state.looseArtworkUrl) {
      URL.revokeObjectURL(state.looseArtworkUrl);
      state.looseArtworkUrl = null;
    }
  }

  function cleanupArtworkUrls() {
    state.artworkUrls.forEach((url) => URL.revokeObjectURL(url));
    state.artworkUrls.clear();
    state.artworkMap.clear();
  }

  function stopLocalPlayback() {
    video.pause();
    video.removeAttribute('src');
    video.load();

    audio.pause();
    audio.removeAttribute('src');
    audio.load();

    setArtwork(null);
    setAudioArtworkMode(false);
    cleanupMediaUrl();
    cleanupEmbeddedArtwork();
    cleanupLooseArtwork();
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

  function pickArtwork(file) {
    const exact = state.artworkMap.get(stem(file.name));
    if (exact) return exact;

    const coverKeys = ['cover', 'coverart', 'coverartwork', 'folder', 'front', 'albumart', 'album'];
    for (let i = 0; i < coverKeys.length; i += 1) {
      const candidate = state.artworkMap.get(coverKeys[i]);
      if (candidate) return candidate;
    }

    const first = state.artworkMap.values().next();
    return first.done ? null : first.value;
  }

  async function fetchLooseArtworkUrl(absolutePath) {
    try {
      const response = await fetch('/__local-artwork?path=' + encodeURIComponent(absolutePath), { cache: 'no-store' });
      if (!response.ok) return null;
      const blob = await response.blob();
      if (!blob || blob.size === 0) return null;
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }

  function mediaUrlFromPath(absolutePath) {
    return '/__local-media?path=' + encodeURIComponent(absolutePath);
  }

  async function extractEmbeddedArtworkFromPath(absolutePath) {
    try {
      const response = await fetch(mediaUrlFromPath(absolutePath), { cache: 'no-store' });
      if (!response.ok) return null;
      const buf = await response.arrayBuffer();
      const bytes = new Uint8Array(buf.slice(0, Math.min(buf.byteLength, 1024 * 1024)));
      if (bytes.length < 10 || String.fromCharCode(bytes[0], bytes[1], bytes[2]) !== 'ID3') return null;
      const version = bytes[3];
      if (version < 2 || version > 4) return null;
      const apic = extractApic(bytes, version);
      if (!apic || !apic.data.length) return null;
      return URL.createObjectURL(new Blob([apic.data], { type: apic.mime }));
    } catch {
      return null;
    }
  }

  async function findLooseArtworkForAudio(file) {
    const nativePath = getNativeFilePath(file);
    if (!nativePath) return null;

    const parentDir = getParentDirectory(nativePath);
    if (!parentDir) return null;

    const base = stem(file.name);
    const candidateNames = [
      base + '.jpg',
      base + '.jpeg',
      base + '.png',
      base + '.webp',
      base + '-cover.jpg',
      base + '-cover.png',
      base + '_cover.jpg',
      base + '_cover.png',
      'cover.jpg',
      'cover.jpeg',
      'cover.png',
      'cover.webp',
      'coverart.jpg',
      'coverart.jpeg',
      'coverart.png',
      'coverartwork.jpg',
      'coverartwork.jpeg',
      'coverartwork.png',
      'folder.jpg',
      'folder.jpeg',
      'folder.png',
      'front.jpg',
      'front.jpeg',
      'front.png'
    ];

    const seen = new Set();
    for (let i = 0; i < candidateNames.length; i += 1) {
      const key = candidateNames[i].toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const absoluteCandidate = joinNativePath(parentDir, candidateNames[i]);
      const url = await fetchLooseArtworkUrl(absoluteCandidate);
      if (url) return url;
    }

    return null;
  }

  async function resolveLooseArtworkViaDesktop(audioPath) {
    if (!window.glitchDesktop || typeof window.glitchDesktop.resolveLocalArtwork !== 'function') {
      return null;
    }

    try {
      const resolvedPath = await window.glitchDesktop.resolveLocalArtwork(audioPath);
      if (!resolvedPath || typeof resolvedPath !== 'string') {
        return null;
      }
      return fetchLooseArtworkUrl(resolvedPath);
    } catch {
      return null;
    }
  }

  function activateUiIfAvailable() {
    if (typeof window.activatePlaybackUi === 'function') {
      try {
        window.activatePlaybackUi('local');
      } catch {
      }
    }
  }

  async function playAt(index) {
    if (index < 0 || index >= state.items.length) return;
    state.index = index;

    const file = state.items[index];
    const nativePath = typeof file === 'string' ? file : getNativeFilePath(file);
    const fileName = typeof file === 'string' ? getFileNameFromPath(file) : (file?.name || 'local media');

    cleanupMediaUrl();
    cleanupEmbeddedArtwork();
    cleanupLooseArtwork();

    state.mediaUrl = nativePath ? mediaUrlFromPath(nativePath) : URL.createObjectURL(file);

    // Stop YouTube visual shell so local playback is visible.
    const ytWarpShell = document.getElementById('ytWarpShell');
    if (ytWarpShell) {
      ytWarpShell.style.display = 'none';
    }

    if ((typeof file === 'string' && getFileExt(file) === 'mp4') || isVideo(file)) {
      setAudioArtworkMode(false);
      audio.pause();
      audio.removeAttribute('src');
      video.style.display = 'block';
      video.src = state.mediaUrl;
      video.loop = true;
      video.play().catch(() => {});
      setArtwork(pickArtwork(file));
      setStatus('Playing MP4: ' + fileName);
    } else {
      video.pause();
      video.removeAttribute('src');
      video.style.display = 'none';

      audio.src = state.mediaUrl;
      audio.loop = true;
      audio.play().catch(() => {});

      const embedded = nativePath
        ? await extractEmbeddedArtworkFromPath(nativePath)
        : await extractEmbeddedArtwork(file);
      const embeddedRenderable = embedded ? await isRenderableArtworkUrl(embedded) : false;
      if (embedded && embeddedRenderable) {
        state.embeddedArtworkUrl = embedded;
        setArtwork(embedded);
        setAudioArtworkMode(true);
        enforceAudioArtworkSurface();
        setStatus('Playing MP3: ' + fileName + ' [art: embedded]');
      } else {
        if (embedded && embedded.startsWith('blob:')) {
          URL.revokeObjectURL(embedded);
        }

        const mappedArtwork = pickArtwork(file);
        if (mappedArtwork) {
          setArtwork(mappedArtwork);
          setAudioArtworkMode(true);
          enforceAudioArtworkSurface();
          setStatus('Playing MP3: ' + fileName + ' [art: selected image]');
        } else {
          const looseArtwork = nativePath
            ? (await resolveLooseArtworkViaDesktop(nativePath)) || (await findLooseArtworkForAudio({ name: fileName, path: nativePath }))
            : await findLooseArtworkForAudio(file);
          if (looseArtwork) {
            state.looseArtworkUrl = looseArtwork;
            setArtwork(looseArtwork);
            setAudioArtworkMode(true);
            enforceAudioArtworkSurface();
            setStatus('Playing MP3: ' + fileName + ' [art: same folder]');
          } else {
            setArtwork(null);
            setAudioArtworkMode(false);
            setStatus('Playing MP3: ' + fileName + ' [art: none found]');
          }
        }
      }
    }

    hideLocalOpenButton();
    activateUiIfAvailable();
  }

  function loadSelection(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    cleanupArtworkUrls();
    state.items = [];

    files.forEach((file) => {
      if (isImage(file)) {
        const url = URL.createObjectURL(file);
        state.artworkUrls.add(url);
        state.artworkMap.set(stem(file.name), url);
        return;
      }

      if (isVideo(file) || isAudio(file)) {
        state.items.push(file);
      }
    });

    if (!state.items.length) {
      setStatus('No MP3/MP4 files selected.');
      return;
    }

    playAt(0);
  }

  function loadSelectionFromPaths(paths) {
    const items = Array.isArray(paths) ? paths.filter((p) => typeof p === 'string' && p.trim()) : [];
    if (!items.length) return;

    cleanupArtworkUrls();
    state.items = [];

    items.forEach((filePath) => {
      const ext = getFileExt(filePath);
      const name = getFileNameFromPath(filePath);

      if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
        state.artworkMap.set(stem(name), mediaUrlFromPath(filePath));
        return;
      }

      if (ext === 'mp4' || ext === 'mp3') {
        state.items.push(filePath);
      }
    });

    if (!state.items.length) {
      setStatus('No MP3/MP4 files selected.');
      return;
    }

    playAt(0);
  }

  openButton.addEventListener('click', async () => {
    if (window.glitchDesktop && typeof window.glitchDesktop.pickLocalMedia === 'function') {
      try {
        const selectedPaths = await window.glitchDesktop.pickLocalMedia();
        if (Array.isArray(selectedPaths) && selectedPaths.length) {
          loadSelectionFromPaths(selectedPaths);
        }
        return;
      } catch {
      }
    }

    fileInput.click();
  });
  fileInput.addEventListener('change', (event) => loadSelection(event.target.files));

  if (wiredButton) {
    wiredButton.addEventListener('click', () => {
      stopLocalPlayback();
    });
  }

  window.addEventListener('beforeunload', () => {
    stopLocalPlayback();
    cleanupArtworkUrls();
  });
})();

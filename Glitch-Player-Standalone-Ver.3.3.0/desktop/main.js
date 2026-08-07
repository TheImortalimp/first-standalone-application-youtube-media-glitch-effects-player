const path = require('path');
const fs = require('fs');
const http = require('http');
const { app, BrowserWindow, shell, dialog, ipcMain } = require('electron');

const webRoot = app.isPackaged
  ? path.join(process.resourcesPath, 'web')
  : path.resolve(__dirname, '..', 'web');
let server = null;

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

const localArtworkExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const localMediaExtensions = new Set(['.mp3', '.mp4', '.jpg', '.jpeg', '.png', '.webp', '.gif']);

function normalizeAbsolutePath(inputPath, allowedExtensions) {
  if (!inputPath || typeof inputPath !== 'string' || !path.isAbsolute(inputPath)) {
    return null;
  }

  const normalized = path.normalize(inputPath);
  if (allowedExtensions && allowedExtensions.size > 0) {
    const ext = path.extname(normalized).toLowerCase();
    if (!allowedExtensions.has(ext)) {
      return null;
    }
  }

  return normalized;
}

function getArtworkCandidates(audioFileName) {
  const ext = path.extname(audioFileName);
  const baseName = path.basename(audioFileName, ext).trim();
  const imageExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

  const baseCandidates = [
    baseName,
    baseName + ' cover',
    baseName + '-cover',
    baseName + '_cover',
    baseName + ' artwork',
    baseName + '-artwork',
    baseName + '_artwork',
    'cover',
    'cover art',
    'coverart',
    'cover artwork',
    'coverartwork',
    'folder',
    'front',
    'album',
    'albumart',
    'album artwork'
  ];

  const results = [];
  baseCandidates.forEach((name) => {
    imageExts.forEach((imageExt) => {
      results.push((name + imageExt).toLowerCase());
    });
  });

  return Array.from(new Set(results));
}

function resolveArtworkForAudioPath(audioPath) {
  const normalizedAudioPath = normalizeAbsolutePath(audioPath, new Set(['.mp3']));
  if (!normalizedAudioPath) {
    return null;
  }

  const parentDir = path.dirname(normalizedAudioPath);
  const candidates = getArtworkCandidates(path.basename(normalizedAudioPath));

  let entries;
  try {
    entries = fs.readdirSync(parentDir, { withFileTypes: true });
  } catch {
    return null;
  }

  const filesByLowerName = new Map();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry.isFile()) continue;
    const lowerName = entry.name.toLowerCase();
    const ext = path.extname(lowerName);
    if (!localArtworkExtensions.has(ext)) continue;
    filesByLowerName.set(lowerName, path.join(parentDir, entry.name));
  }

  for (let i = 0; i < candidates.length; i += 1) {
    const hit = filesByLowerName.get(candidates[i]);
    if (hit) {
      return hit;
    }
  }

  return null;
}

function resolveFilePath(urlPath) {
  const safePath = decodeURIComponent((urlPath || '/').split('?')[0]);
  const normalized = safePath === '/' ? '/glitch-canvas-youtube-merged.html' : safePath;
  const requested = path.normalize(path.join(webRoot, normalized));

  if (!requested.startsWith(webRoot)) {
    return null;
  }

  return requested;
}

function resolveLooseArtworkPath(requestUrl) {
  try {
    const parsed = new URL(requestUrl || '/', 'http://127.0.0.1');
    if (parsed.pathname !== '/__local-artwork') {
      return null;
    }

    const rawPath = parsed.searchParams.get('path');
    return normalizeAbsolutePath(rawPath, localArtworkExtensions);
  } catch {
    return null;
  }
}

function resolveLocalMediaPath(requestUrl) {
  try {
    const parsed = new URL(requestUrl || '/', 'http://127.0.0.1');
    if (parsed.pathname !== '/__local-media') {
      return null;
    }

    const rawPath = parsed.searchParams.get('path');
    return normalizeAbsolutePath(rawPath, localMediaExtensions);
  } catch {
    return null;
  }
}

function sendFileResponse(filePath, res) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

function createStaticServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const localMediaPath = resolveLocalMediaPath(req.url || '/');
      if (localMediaPath) {
        sendFileResponse(localMediaPath, res);
        return;
      }

      const looseArtworkPath = resolveLooseArtworkPath(req.url || '/');
      if (looseArtworkPath) {
        sendFileResponse(looseArtworkPath, res);
        return;
      }

      const filePath = resolveFilePath(req.url || '/');
      if (!filePath) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = mimeTypes[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': 'no-store'
        });
        res.end(data);
      });
    });

    server.on('error', (error) => reject(error));
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Unable to bind local server.'));
        return;
      }
      resolve(`http://127.0.0.1:${address.port}/glitch-canvas-youtube-merged.html`);
    });
  });
}

function createWindow(startUrl) {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    autoHideMenuBar: true,
    backgroundColor: '#0a1117',
    webPreferences: {
      contextIsolation: true,
      sandbox: false,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  win.loadURL(startUrl);
}

ipcMain.handle('pick-local-media', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Local MP3/MP4 and Artwork',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Media and Artwork', extensions: ['mp3', 'mp4', 'jpg', 'jpeg', 'png', 'webp', 'gif'] },
      { name: 'Audio', extensions: ['mp3'] },
      { name: 'Video', extensions: ['mp4'] },
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });

  if (result.canceled || !Array.isArray(result.filePaths)) {
    return [];
  }

  return result.filePaths;
});

ipcMain.handle('resolve-local-artwork', async (_event, audioPath) => {
  const resolved = resolveArtworkForAudioPath(audioPath);
  return resolved || null;
});

app.whenReady().then(async () => {
  try {
    const startUrl = await createStaticServer();
    createWindow(startUrl);
  } catch (error) {
    console.error('Failed to start desktop runtime:', error);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && server) {
      const address = server.address();
      if (address && typeof address !== 'string') {
        createWindow(`http://127.0.0.1:${address.port}/glitch-canvas-youtube-merged.html`);
      }
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (server) {
    server.close();
    server = null;
  }
});

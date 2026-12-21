// Signal desktop shell. Deliberately minimal: no Node APIs are exposed to the
// renderer, all navigation stays inside the bundled files, and external links
// open in the teacher's normal browser.
const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_ID = 'com.purysho.signal';
const SMOKE = process.argv.includes('--smoke');
const DIST = path.join(__dirname, '..', 'dist');
const INDEX_FILE = path.join(DIST, 'index.html');
const DISPLAY_FILE = path.join(DIST, 'display.html');

let mainWindow = null;
const displayWindows = new Set();

app.setAppUserModelId(APP_ID);

function isAllowedLocalUrl(target) {
  try {
    const url = new URL(target);
    if (url.protocol !== 'file:') return false;
    const decoded = decodeURIComponent(url.pathname);
    const indexPath = decodeURIComponent(new URL(pathToFileURL(INDEX_FILE)).pathname);
    const displayPath = decodeURIComponent(new URL(pathToFileURL(DISPLAY_FILE)).pathname);
    return decoded === indexPath || decoded === displayPath;
  } catch {
    return false;
  }
}

function openExternal(target) {
  try {
    const url = new URL(target);
    if (url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:') {
      void shell.openExternal(url.toString());
    }
  } catch {
    // Ignore malformed or non-web links.
  }
}

function secureWebPreferences() {
  return {
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
    webviewTag: false,
    spellcheck: false,
    devTools: !app.isPackaged,
  };
}

function hardenWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedLocalUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1280,
          height: 720,
          autoHideMenuBar: true,
          backgroundColor: '#173047',
          webPreferences: secureWebPreferences(),
        },
      };
    }
    openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedLocalUrl(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#173047',
    title: 'Signal',
    autoHideMenuBar: true,
    webPreferences: secureWebPreferences(),
  });
  hardenWindow(mainWindow);
  mainWindow.once('ready-to-show', () => {
    if (!SMOKE) mainWindow.show();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    for (const win of displayWindows) {
      if (!win.isDestroyed()) win.close();
    }
    displayWindows.clear();
  });
  mainWindow.webContents.on('did-create-window', (child) => {
    displayWindows.add(child);
    hardenWindow(child);
    child.on('closed', () => displayWindows.delete(child));
  });
  void mainWindow.loadFile(INDEX_FILE);
  return mainWindow;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID);
    const win = createMainWindow();

    if (SMOKE) {
      const finish = (code) => {
        if (win.isDestroyed()) return;
        win.destroy();
        app.exit(code);
      };
      win.webContents.once('did-finish-load', () => {
        setTimeout(() => finish(0), 1500);
      });
      win.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
        console.error(`Signal smoke failed (${errorCode}): ${errorDescription}`);
        finish(1);
      });
      setTimeout(() => {
        console.error('Signal smoke timed out before the window finished loading.');
        finish(1);
      }, 30000);
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || SMOKE) app.quit();
  });
}

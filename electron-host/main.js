/**
 * Electron Main Process
 * Sets up the host application windows and WebSocket server
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
// Phase 4: Use Round Table WebSocket Server
import { RoundTableWebSocketServer } from './src/server/round-table-websocket-server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let hostPanelWindow = null;
let projectorWindow = null;
let wsServer = null;

/**
 * Create the host control panel window
 */
function createHostPanel() {
  hostPanelWindow = new BrowserWindow({
    width: 600,
    height: 800,
    title: 'Quiz Host Control Panel',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  hostPanelWindow.loadFile('src/renderer/host-panel.html');
  
  // Open DevTools in development
  hostPanelWindow.webContents.openDevTools();

  hostPanelWindow.on('closed', () => {
    hostPanelWindow = null;
  });
}

/**
 * Create the projector display window
 */
function createProjector() {
  projectorWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    title: 'Quiz of the Dragon - Projector',
    // fullscreen: true,  // Uncomment for production
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  projectorWindow.loadFile('src/renderer/projector.html');
  
  // Open DevTools in development
  projectorWindow.webContents.openDevTools();

  projectorWindow.on('closed', () => {
    projectorWindow = null;
  });
}

/**
 * Initialize WebSocket server
 */
function initializeWebSocketServer() {
  wsServer = new RoundTableWebSocketServer();
  
  // Set callback for renderer notifications
  wsServer.setElectronCallback((event, data) => {
    if (projectorWindow) {
      projectorWindow.webContents.send(event, data);
    }
    if (hostPanelWindow) {
      hostPanelWindow.webContents.send(event, data);
    }
  });
  
  wsServer.start();

  // Forward game state updates to renderer windows
  setInterval(() => {
    if (hostPanelWindow) {
      const state = wsServer.sessionManager.getSessionState();
      hostPanelWindow.webContents.send('game-state-update', state);
    }
    if (projectorWindow) {
      const state = wsServer.sessionManager.getSessionState();
      projectorWindow.webContents.send('game-state-update', state);
      projectorWindow.webContents.send('session-state-update', state);
    }
  }, 500);  // Update UI every 500ms
}

/**
 * IPC Handlers - Host Control Commands
 */

ipcMain.handle('host:start-session', async () => {
  try {
    wsServer.sessionManager.startSession();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:begin-game', async () => {
  try {
    await wsServer.sessionManager.beginGame();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:end-session', async () => {
  try {
    wsServer.sessionManager.endSession();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:skip-break', async () => {
  try {
    wsServer.sessionManager.breakPhaseManager.skip();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:get-state', async () => {
  return wsServer.sessionManager.getSessionState();
});

/**
 * App lifecycle
 */

app.whenReady().then(() => {
  createHostPanel();
  createProjector();
  initializeWebSocketServer();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createHostPanel();
      createProjector();
    }
  });
});

app.on('window-all-closed', () => {
  if (wsServer) {
    wsServer.stop();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

/**
 * Electron Main Process
 * Sets up the host application windows and WebSocket server
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { GameWebSocketServer } from './src/server/websocket-server.js';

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
  wsServer = new GameWebSocketServer();
  wsServer.start();

  // Forward game state updates to renderer windows
  setInterval(() => {
    if (hostPanelWindow) {
      const state = wsServer.getGameState();
      hostPanelWindow.webContents.send('game-state-update', state);
    }
    if (projectorWindow) {
      const state = wsServer.getGameState();
      projectorWindow.webContents.send('game-state-update', state);
    }
  }, 500);  // Update UI every 500ms
}

/**
 * IPC Handlers - Host Control Commands
 */

ipcMain.handle('host:start-session', async () => {
  try {
    const state = wsServer.startSession();
    return { success: true, state };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:start-game', async () => {
  try {
    const questionData = wsServer.startGame();
    
    // Send question to projector
    if (projectorWindow) {
      projectorWindow.webContents.send('question-start', questionData);
    }
    
    return { success: true, questionData };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:resolve-round', async () => {
  try {
    const results = wsServer.resolveRound();
    
    // Send results to projector
    if (projectorWindow) {
      projectorWindow.webContents.send('round-results', results);
    }
    
    return { success: true, results };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:continue-game', async () => {
  try {
    const result = wsServer.continueGame();
    
    // Send to projector based on state
    if (projectorWindow) {
      if (wsServer.gameState.state === 'RESULTS') {
        projectorWindow.webContents.send('game-end', result);
      } else {
        projectorWindow.webContents.send('question-start', result);
      }
    }
    
    return { success: true, result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:end-session', async () => {
  try {
    const state = wsServer.endSession();
    return { success: true, state };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('host:get-state', async () => {
  return wsServer.getGameState();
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

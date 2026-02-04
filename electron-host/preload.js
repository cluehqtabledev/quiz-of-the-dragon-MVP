/**
 * Preload Script
 * Exposes safe APIs to renderer processes
 */

const { contextBridge, ipcRenderer } = require('electron');

// Expose host control API
contextBridge.exposeInMainWorld('hostAPI', {
  startSession: () => ipcRenderer.invoke('host:start-session'),
  beginGame: () => ipcRenderer.invoke('host:begin-game'),
  skipBreak: () => ipcRenderer.invoke('host:skip-break'),
  endSession: () => ipcRenderer.invoke('host:end-session'),
  getState: () => ipcRenderer.invoke('host:get-state'),
  
  // Listen to game state updates
  onGameStateUpdate: (callback) => {
    ipcRenderer.on('game-state-update', (event, state) => callback(state));
  },
  
  // Listen to session state updates
  onSessionStateUpdate: (callback) => {
    ipcRenderer.on('session-state-update', (event, state) => callback(state));
  },
  
  // Phase 4: Animation triggers
  onAnimationTrigger: (callback) => {
    ipcRenderer.on('animation-trigger', (event, data) => callback(data));
  },
  
  // Phase 4: Round results for answer line
  onRoundResults: (callback) => {
    ipcRenderer.on('round-results', (event, data) => callback(data));
  }
});

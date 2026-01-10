/**
 * Preload Script
 * Exposes safe APIs to renderer processes
 */

const { contextBridge, ipcRenderer } = require('electron');

// Expose host control API
contextBridge.exposeInMainWorld('hostAPI', {
  startSession: () => ipcRenderer.invoke('host:start-session'),
  startGame: () => ipcRenderer.invoke('host:start-game'),
  resolveRound: () => ipcRenderer.invoke('host:resolve-round'),
  continueGame: () => ipcRenderer.invoke('host:continue-game'),
  endSession: () => ipcRenderer.invoke('host:end-session'),
  getState: () => ipcRenderer.invoke('host:get-state'),
  
  // Listen to game state updates
  onGameStateUpdate: (callback) => {
    ipcRenderer.on('game-state-update', (event, state) => callback(state));
  },
  
  onQuestionStart: (callback) => {
    ipcRenderer.on('question-start', (event, data) => callback(data));
  },
  
  onRoundResults: (callback) => {
    ipcRenderer.on('round-results', (event, data) => callback(data));
  },
  
  onGameEnd: (callback) => {
    ipcRenderer.on('game-end', (event, data) => callback(data));
  }
});

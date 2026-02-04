/**
 * Host Control Panel UI Logic - Phase 4
 */

let currentState = {
  state: 'IDLE',
  players: [],
  elapsedTime: 0,
  currentMiniGame: null,
  bankTotal: 0
};

// DOM Elements
const gameStateEl = document.getElementById('game-state');
const timeElapsedEl = document.getElementById('time-elapsed');
const currentGameEl = document.getElementById('current-game');
const bankTotalEl = document.getElementById('bank-total');
const playerCountEl = document.getElementById('player-count');
const playersListEl = document.getElementById('players-list');
const activityLogEl = document.getElementById('activity-log');

const btnStartSession = document.getElementById('btn-start-session');
const btnBeginGame = document.getElementById('btn-begin-game');
const btnSkipBreak = document.getElementById('btn-skip-break');
const btnEndSession = document.getElementById('btn-end-session');

/**
 * Initialize
 */
function init() {
  // Set up button event listeners
  btnStartSession.addEventListener('click', handleStartSession);
  btnBeginGame.addEventListener('click', handleBeginGame);
  btnSkipBreak.addEventListener('click', handleSkipBreak);
  btnEndSession.addEventListener('click', handleEndSession);

  // Listen for game state updates from main process
  window.hostAPI.onGameStateUpdate((state) => {
    updateGameState(state);
  });

  // Initial state fetch
  loadGameState();
  
  // Refresh state every second
  setInterval(loadGameState, 1000);
}

/**
 * Load current game state
 */
async function loadGameState() {
  const state = await window.hostAPI.getState();
  updateGameState(state);
}

/**
 * Update UI with game state
 */
function updateGameState(state) {
  currentState = state;

  // Update status displays
  gameStateEl.textContent = state.state;
  timeElapsedEl.textContent = `${Math.floor(state.elapsedTime)} min`;
  currentGameEl.textContent = state.currentMiniGame || 'None';
  bankTotalEl.textContent = `${state.bankTotal} coins`;
  playerCountEl.textContent = state.players.length;

  // Update players list
  updatePlayersList(state.players);

  // Update button states
  updateButtonStates(state.state, state.players.length);
}

/**
 * Update players list display
 */
function updatePlayersList(players) {
  if (players.length === 0) {
    playersListEl.innerHTML = '<p class="placeholder">No players connected</p>';
    return;
  }

  playersListEl.innerHTML = players.map(player => {
    const roleIcon = player.role === 'BLACK_KNIGHT' ? '⚔️' : '';
    const coinCount = player.coins || 0;
    const statusClass = player.connected ? 'connected' : 'disconnected';
    
    return `
      <div class="player-item ${statusClass}">
        <span class="player-name">${roleIcon} ${player.name}</span>
        <span class="player-status">${coinCount} coins</span>
      </div>
    `;
  }).join('');
}

/**
 * Update button enabled/disabled states based on game state
 */
function updateButtonStates(gameState, playerCount) {
  // Reset all buttons
  btnStartSession.disabled = false;
  btnBeginGame.disabled = true;
  btnSkipBreak.disabled = true;
  btnEndSession.disabled = true;

  switch (gameState) {
    case 'IDLE':
      btnStartSession.disabled = false;
      break;

    case 'LOBBY':
      btnStartSession.disabled = true;
      btnBeginGame.disabled = playerCount < 2;  // Need at least 2 players
      btnEndSession.disabled = false;
      break;

    case 'ROLE_ASSIGNMENT':
    case 'MINIGAME_ACTIVE':
      btnEndSession.disabled = false;
      break;

    case 'BREAK':
      btnSkipBreak.disabled = false;
      btnEndSession.disabled = false;
      break;

    case 'END_GAME':
      // All disabled after game ends
      break;
  }
}

/**
 * Log activity message
 */
function logActivity(message) {
  const timestamp = new Date().toLocaleTimeString();
  const entry = document.createElement('p');
  entry.className = 'log-entry';
  entry.textContent = `[${timestamp}] ${message}`;
  activityLogEl.insertBefore(entry, activityLogEl.firstChild);

  // Keep only last 20 entries
  while (activityLogEl.children.length > 20) {
    activityLogEl.removeChild(activityLogEl.lastChild);
  }
}

/**
 * Button Handlers
 */

async function handleStartSession() {
  const result = await window.hostAPI.startSession();
  if (result.success) {
    logActivity('Session started - waiting for players');
  } else {
    logActivity(`Error: ${result.error}`);
  }
}

async function handleBeginGame() {
  const result = await window.hostAPI.beginGame();
  if (result.success) {
    logActivity('Game beginning - assigning roles');
  } else {
    logActivity(`Error: ${result.error}`);
  }
}

async function handleSkipBreak() {
  const result = await window.hostAPI.skipBreak();
  if (result.success) {
    logActivity('Break skipped - starting next game');
  } else {
    logActivity(`Error: ${result.error}`);
  }
}

async function handleEndSession() {
  if (confirm('Are you sure you want to end the session?')) {
    const result = await window.hostAPI.endSession();
    if (result.success) {
      logActivity('Session ended');
    } else {
      logActivity(`Error: ${result.error}`);
    }
  }
}

/**
 * Log activity
 */
function logActivity(message) {
  const timestamp = new Date().toLocaleTimeString();
  const entry = document.createElement('p');
  entry.className = 'log-entry';
  entry.textContent = `[${timestamp}] ${message}`;
  activityLogEl.insertBefore(entry, activityLogEl.firstChild);
  
  // Keep only last 50 entries
  while (activityLogEl.children.length > 50) {
    activityLogEl.removeChild(activityLogEl.lastChild);
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

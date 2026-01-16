/**
 * Host Control Panel UI Logic
 */

let currentState = {
  state: 'IDLE',
  players: [],
  currentRound: 0,
  totalRounds: 0
};

// DOM Elements
const gameStateEl = document.getElementById('game-state');
const currentRoundEl = document.getElementById('current-round');
const playerCountEl = document.getElementById('player-count');
const playersListEl = document.getElementById('players-list');
const activityLogEl = document.getElementById('activity-log');

const btnStartSession = document.getElementById('btn-start-session');
const btnStartGame = document.getElementById('btn-start-game');
const btnResolveRound = document.getElementById('btn-resolve-round');
const btnContinue = document.getElementById('btn-continue');
const btnEndSession = document.getElementById('btn-end-session');

/**
 * Initialize
 */
function init() {
  // Set up button event listeners
  btnStartSession.addEventListener('click', handleStartSession);
  btnStartGame.addEventListener('click', handleStartGame);
  btnResolveRound.addEventListener('click', handleResolveRound);
  btnContinue.addEventListener('click', handleContinue);
  btnEndSession.addEventListener('click', handleEndSession);

  // Listen for game state updates from main process
  window.hostAPI.onGameStateUpdate((state) => {
    updateGameState(state);
  });

  window.hostAPI.onQuestionStart((data) => {
    logActivity(`Question ${data.roundNumber} started: ${data.question.text}`);
  });

  window.hostAPI.onRoundResults((data) => {
    logActivity(`Round resolved. Safe segment: ${data.safeSegment.min.toFixed(0)} - ${data.safeSegment.max.toFixed(0)}`);
  });

  window.hostAPI.onGameEnd((data) => {
    logActivity('Game ended!');
  });

  // Initial state fetch
  loadGameState();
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
  currentRoundEl.textContent = `${state.currentRound} / ${state.totalRounds}`;
  
  const connectedPlayers = state.players.filter(p => p.connected);
  playerCountEl.textContent = connectedPlayers.length;

  // Update players list
  updatePlayersList(state.players);

  // Update button states
  updateButtonStates(state.state, connectedPlayers.length);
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
    const statusIcon = player.connected ? 
      (player.isAlive === false ? '💀 Eliminated' :
       player.submitted ? '✓ Submitted' : '⏳ Waiting') : 
      '⚫ Disconnected';
    
    const statusClass = player.isAlive === false ? 'eliminated' : 
                        player.connected ? 'connected' : 'disconnected';
    
    return `
      <div class="player-item ${statusClass}">
        <span class="player-name">${player.name}</span>
        <span class="player-status">${statusIcon}</span>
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
  btnStartGame.disabled = true;
  btnResolveRound.disabled = true;
  btnContinue.disabled = true;
  btnEndSession.disabled = true;

  switch (gameState) {
    case 'IDLE':
      btnStartSession.disabled = false;
      break;

    case 'LOBBY':
      btnStartSession.disabled = true;
      btnStartGame.disabled = playerCount < 2;  // Need at least 2 players
      btnEndSession.disabled = false;
      break;

    case 'QUESTION':
      btnResolveRound.disabled = false;
      btnEndSession.disabled = false;
      break;

    case 'RESOLUTION':
      btnContinue.disabled = false;
      btnEndSession.disabled = false;
      break;

    case 'RESULTS':
      btnEndSession.disabled = false;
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

async function handleStartGame() {
  const result = await window.hostAPI.startGame();
  if (result.success) {
    logActivity('Game started!');
  } else {
    logActivity(`Error: ${result.error}`);
  }
}

async function handleResolveRound() {
  const result = await window.hostAPI.resolveRound();
  if (result.success) {
    logActivity('Round resolved');
  } else {
    logActivity(`Error: ${result.error}`);
  }
}

async function handleContinue() {
  const result = await window.hostAPI.continueGame();
  if (result.success) {
    logActivity('Continuing...');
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

// Initialize when DOM is ready
init();

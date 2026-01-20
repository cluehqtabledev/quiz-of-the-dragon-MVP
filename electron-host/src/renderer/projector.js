/**
 * Projector Display Logic
 * Main game board visualization
 */

let currentGameState = null;
let currentQuestion = null;
let currentResults = null;
let countdownInterval = null;

// DOM screen elements
const screenLobby = document.getElementById('screen-lobby');
const screenQuestion = document.getElementById('screen-question');
const screenResolution = document.getElementById('screen-resolution');
const screenResults = document.getElementById('screen-results');

/**
 * Initialize
 */
function init() {
  // Listen for game state updates
  window.hostAPI.onGameStateUpdate((state) => {
    currentGameState = state;
    updateDisplay(state);
  });

  window.hostAPI.onQuestionStart((data) => {
    currentQuestion = data;
    showQuestionScreen(data);
  });

  window.hostAPI.onRoundResults((data) => {
    currentResults = data;
    showResultsScreen(data);
  });

  window.hostAPI.onGameEnd((data) => {
    showFinalResults(data);
  });

  // Show initial lobby screen
  showScreen('lobby');
}

/**
 * Show a specific screen
 */
function showScreen(screenName) {
  screenLobby.style.display = 'none';
  screenQuestion.style.display = 'none';
  screenResolution.style.display = 'none';
  screenResults.style.display = 'none';

  switch (screenName) {
    case 'lobby':
      screenLobby.style.display = 'flex';
      break;
    case 'question':
      screenQuestion.style.display = 'flex';
      break;
    case 'resolution':
      screenResolution.style.display = 'flex';
      break;
    case 'results':
      screenResults.style.display = 'flex';
      break;
  }
}

/**
 * Update display based on game state
 */
function updateDisplay(state) {
  if (state.state === 'IDLE' || state.state === 'LOBBY') {
    showLobbyScreen(state);
  } else if (state.state === 'QUESTION') {
    updateSubmissionIndicators(state.players);
  }
}

/**
 * Show lobby screen
 */
function showLobbyScreen(state) {
  showScreen('lobby');

  const lobbyMessage = document.getElementById('lobby-message');
  const lobbyPlayers = document.getElementById('lobby-players');

  if (state.state === 'IDLE') {
    lobbyMessage.textContent = 'Waiting to start session...';
    lobbyPlayers.innerHTML = '';
  } else if (state.state === 'LOBBY') {
    lobbyMessage.textContent = 'Waiting for players to connect...';
    
    const connectedPlayers = state.players.filter(p => p.connected);
    if (connectedPlayers.length === 0) {
      lobbyPlayers.innerHTML = '<p class="no-players">No players connected yet</p>';
    } else {
      lobbyPlayers.innerHTML = connectedPlayers.map(player => `
        <div class="player-card">
          <div class="player-icon">👤</div>
          <div class="player-name">${player.name}</div>
        </div>
      `).join('');
    }
  }
}

/**
 * Show question screen
 */
function showQuestionScreen(data) {
  showScreen('question');

  document.getElementById('question-round').textContent = data.roundNumber;
  document.getElementById('question-text').textContent = data.question.text;
  document.getElementById('range-min').textContent = data.question.minValue;
  document.getElementById('range-max').textContent = data.question.maxValue;
  document.getElementById('range-unit').textContent = data.question.unit;

  // Start countdown if time limit exists
  if (data.timeLimit) {
    startCountdown(data.timeLimit);
  } else {
    document.getElementById('countdown-display').style.display = 'none';
  }

  // Render wedge visualization
  renderWedgeDisplay(data.question.minValue, data.question.maxValue, currentGameState.players.length);

  // Initialize submission indicators
  updateSubmissionIndicators(currentGameState.players);
}

/**
 * Start countdown timer
 */
function startCountdown(timeLimit) {
  stopCountdown();
  
  const countdownDisplay = document.getElementById('countdown-display');
  const countdownSeconds = document.getElementById('countdown-seconds');
  
  countdownDisplay.style.display = 'block';
  
  let remainingTime = timeLimit;
  const updateTimer = () => {
    const seconds = Math.ceil(remainingTime / 1000);
    countdownSeconds.textContent = seconds;
    
    if (remainingTime <= 10000) {
      countdownDisplay.classList.add('warning');
    }
    
    remainingTime -= 100;
    
    if (remainingTime < 0) {
      stopCountdown();
    }
  };
  
  updateTimer();
  countdownInterval = setInterval(updateTimer, 100);
}

/**
 * Stop countdown timer
 */
function stopCountdown() {
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  const countdownDisplay = document.getElementById('countdown-display');
  if (countdownDisplay) {
    countdownDisplay.classList.remove('warning');
  }
}

/**
 * Update submission indicators
 */
function updateSubmissionIndicators(players) {
  const indicatorsEl = document.getElementById('submission-indicators');
  
  const alivePlayers = players.filter(p => p.connected && (p.isAlive !== false));
  const submittedCount = alivePlayers.filter(p => p.submitted).length;
  const totalCount = alivePlayers.length;
  
  let html = `<div class="submission-summary">Submitted: ${submittedCount} / ${totalCount}</div>`;
  html += '<div class="indicators-list">';
  
  alivePlayers.forEach(player => {
    html += `
      <div class="indicator ${player.submitted ? 'submitted' : 'waiting'}">
        <span class="player-name">${player.name}</span>
        <span class="status">${player.submitted ? '✓ Submitted' : '⏳ Waiting'}</span>
      </div>
    `;
  });
  
  html += '</div>';
  indicatorsEl.innerHTML = html;
}

/**
 * Render wedge display (simple placeholder visualization)
 */
function renderWedgeDisplay(minValue, maxValue, playerCount) {
  const wedgeDisplayEl = document.getElementById('wedge-display');
  const range = maxValue - minValue;
  const segmentSize = range / playerCount;

  let html = '<div class="wedges">';
  for (let i = 0; i < playerCount; i++) {
    const segmentMin = minValue + (i * segmentSize);
    const segmentMax = minValue + ((i + 1) * segmentSize);
    
    html += `
      <div class="wedge" data-segment="${i}">
        <div class="wedge-label">Segment ${i + 1}</div>
        <div class="wedge-range">${segmentMin.toFixed(0)} - ${segmentMax.toFixed(0)}</div>
      </div>
    `;
  }
  html += '</div>';
  
  wedgeDisplayEl.innerHTML = html;
}

/**
 * Show results screen (resolution)
 */
function showResultsScreen(data) {
  showScreen('resolution');

  document.getElementById('correct-answer').textContent = data.correctAnswer;

  // Render wedge with safe segment highlighted
  renderWedgeWithSafeSegment(data.safeSegment, currentQuestion.question.minValue, currentQuestion.question.maxValue, currentGameState.players.length);

  // Display player results
  const resultsListEl = document.getElementById('results-list');
  resultsListEl.innerHTML = data.results.map(result => `
    <div class="result-item ${result.isSafe ? 'safe' : 'burned'}">
      <span class="player-name">${result.playerName}</span>
      <span class="submitted-value">${result.submittedValue}</span>
      <span class="result-badge">${result.isSafe ? '✓ SAFE' : '✗ BURNED'}</span>
    </div>
  `).join('');
}

/**
 * Render wedge display with safe segment highlighted
 */
function renderWedgeWithSafeSegment(safeSegment, minValue, maxValue, playerCount) {
  const wedgeResultDisplayEl = document.getElementById('wedge-result-display');
  const range = maxValue - minValue;
  const segmentSize = range / playerCount;

  let html = '<div class="wedges">';
  for (let i = 0; i < playerCount; i++) {
    const segmentMin = minValue + (i * segmentSize);
    const segmentMax = minValue + ((i + 1) * segmentSize);
    
    // Check if this segment is the safe segment
    const isSafe = Math.abs(segmentMin - safeSegment.min) < 0.01 && 
                   Math.abs(segmentMax - safeSegment.max) < 0.01;
    
    html += `
      <div class="wedge ${isSafe ? 'safe-segment' : 'danger-segment'}" data-segment="${i}">
        <div class="wedge-label">${isSafe ? '✓ SAFE' : '✗ DANGER'}</div>
        <div class="wedge-range">${segmentMin.toFixed(0)} - ${segmentMax.toFixed(0)}</div>
      </div>
    `;
  }
  html += '</div>';
  
  wedgeResultDisplayEl.innerHTML = html;
}

/**
 * Show final results
 */
function showFinalResults(data) {
  showScreen('results');

  const finalStandingsEl = document.getElementById('final-standings');
  
  finalStandingsEl.innerHTML = `
    <table class="standings-table">
      <thead>
        <tr>
          <th>Rank</th>
          <th>Player</th>
          <th>Rounds Survived</th>
        </tr>
      </thead>
      <tbody>
        ${data.finalStandings.map((standing, index) => `
          <tr class="${index === 0 ? 'winner' : ''}">
            <td class="rank">${index + 1}</td>
            <td class="player-name">${standing.playerName}</td>
            <td class="score">${standing.roundsSurvived}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

// Initialize when DOM is ready
init();

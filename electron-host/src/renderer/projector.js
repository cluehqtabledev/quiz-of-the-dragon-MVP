/**
 * Projector Display Logic
 * Main game board visualization with Round Table (Phase 4)
 */

// Import Round Table renderer
import { RoundTableRenderer } from './components/round-table-renderer.js';

let currentGameState = null;
let currentQuestion = null;
let currentResults = null;
let countdownInterval = null;
let roundTableRenderer = null;

// DOM screen elements
const screenRoundTable = document.getElementById('screen-round-table');
const screenLobby = document.getElementById('screen-lobby');
const screenQuestion = document.getElementById('screen-question');
const screenResolution = document.getElementById('screen-resolution');
const screenResults = document.getElementById('screen-results');

/**
 * Initialize
 */
function init() {
  console.log('Projector initializing with Round Table...');
  
  // Initialize Round Table renderer
  const svgContainer = document.getElementById('round-table-svg-container');
  if (svgContainer) {
    const width = svgContainer.clientWidth || 800;
    const height = svgContainer.clientHeight || 800;
    roundTableRenderer = new RoundTableRenderer(svgContainer);
    roundTableRenderer.initialize(width, height);
  } else {
    console.error('[Projector] SVG container not found!');
  }
  
  // Listen for game state updates
  window.hostAPI.onGameStateUpdate((state) => {
    currentGameState = state;
    updateDisplay(state);
  });

  // Listen for session state updates
  window.hostAPI.onSessionStateUpdate((state) => {
    currentGameState = state;
    updateDisplay(state);
  });

  // Listen for animation triggers (Phase 4)
  if (window.hostAPI.onAnimationTrigger) {
    window.hostAPI.onAnimationTrigger((data) => {
      handleAnimationTrigger(data);
    });
  }

  // Listen for round results to display answer line
  if (window.hostAPI.onRoundResults) {
    window.hostAPI.onRoundResults((data) => {
      handleRoundResults(data);
    });
  }

  // Show Round Table screen by default
  showScreen('round-table');
}

/**
 * Show a specific screen
 */
function showScreen(screenName) {
  screenRoundTable.style.display = 'none';
  screenLobby.style.display = 'none';
  screenQuestion.style.display = 'none';
  screenResolution.style.display = 'none';
  screenResults.style.display = 'none';

  switch (screenName) {
    case 'round-table':
      screenRoundTable.style.display = 'flex';
      break;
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
  console.log('Updating projector:', state);
  
  // Clear previous game state when starting a new game
  if (state.currentMiniGame && currentGameState && currentGameState.currentMiniGame !== state.currentMiniGame) {
    console.log('[Projector] New game detected, clearing previous state');
    clearGameState();
  }
  
  // Update Round Table display
  if (state.currentMiniGame) {
    document.getElementById('current-game-name').textContent = state.currentMiniGame;
  }
  
  if (state.bankTotal !== undefined) {
    document.getElementById('bank-total-display').textContent = `${state.bankTotal} 🪙`;
  }
  
  if (state.elapsedTime !== undefined) {
    const minutes = Math.floor(state.elapsedTime);
    const seconds = Math.floor((state.elapsedTime % 1) * 60);
    document.getElementById('session-time-display').textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
  
  // Update player positions
  if (state.players && roundTableRenderer) {
    roundTableRenderer.assignPlayers(state.players);
  }
  
  // Show appropriate screen based on state
  if (state.state === 'IDLE') {
    showScreen('round-table');
  } else if (state.state === 'LOBBY') {
    // During lobby, show Round Table with connected players
    showScreen('round-table');
  } else if (state.state === 'ROLE_ASSIGNMENT' || state.state === 'MINIGAME_ACTIVE' || state.state === 'BREAK') {
    showScreen('round-table');
  } else if (state.state === 'QUESTION') {
    updateSubmissionIndicators(state.players);
  }
  
  // Always keep round table visible
  showScreen('round-table');
}

/**
 * Clear previous game state
 */
function clearGameState() {
  console.log('[Projector] Clearing game state');
  
  // Clear question data
  currentQuestion = null;
  currentResults = null;
  
  // Stop any running countdowns
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
  
  // Clear answer line if visible
  if (roundTableRenderer) {
    roundTableRenderer.clearAnswerLine();
  }
}

/**
 * Handle animation triggers from server
 */
function handleAnimationTrigger(data) {
  if (!roundTableRenderer) return;

  const { type, data: animData } = data;
  
  console.log('[Projector] Animation trigger:', type);

  switch (type) {
    case 'RING_OF_FIRE_START':
      if (animData && animData.duration) {
        roundTableRenderer.startRingOfFireCountdown(
          animData.duration,
          () => console.log('[Projector] Ring of fire - 10s warning'),
          () => console.log('[Projector] Ring of fire complete')
        );
      }
      break;

    case 'DRAGON_FIRE_SWEEP':
      if (animData && animData.safeSegmentIndex !== undefined) {
        roundTableRenderer.dragonFireSweep(
          0,  // Start from segment 0
          animData.safeSegmentIndex,
          () => console.log('[Projector] Dragon fire sweep complete')
        );
      }
      break;

    case 'CLEAR_PATTERN':
      // Clear any pattern drawings on the Round Table
      if (roundTableRenderer && roundTableRenderer.clearPattern) {
        roundTableRenderer.clearPattern();
      }
      console.log('[Projector] Pattern cleared');
      break;

    case 'SHOW_PATTERN':
      // Display a pattern on the Round Table
      if (animData && animData.pattern && roundTableRenderer && roundTableRenderer.showPattern) {
        roundTableRenderer.showPattern(animData.pattern);
      }
      console.log('[Projector] Pattern shown:', animData?.pattern);
      break;

    case 'SHOW_SEQUENCE':
      // Display a sequence on the Round Table
      if (animData && animData.sequence && roundTableRenderer && roundTableRenderer.showSequence) {
        roundTableRenderer.showSequence(animData.sequence);
      }
      console.log('[Projector] Sequence shown:', animData?.sequence);
      break;

    case 'GRENADE_PASS':
      // Show grenade passing animation
      if (animData && roundTableRenderer && roundTableRenderer.animateGrenade) {
        roundTableRenderer.animateGrenade(animData.fromSegment, animData.toSegment);
      }
      console.log('[Projector] Grenade pass animation');
      break;

    case 'GRENADE_SPAWN':
      // Highlight segment where grenade spawns
      if (animData && animData.segmentIndex !== undefined && roundTableRenderer) {
        roundTableRenderer.highlightSegment(animData.segmentIndex, 'danger');
      }
      console.log('[Projector] Grenade spawned at segment', animData?.segmentIndex);
      break;

    case 'EXPLOSION_BLAST':
      // Highlight explosion epicenter and blast radius
      if (animData && animData.affectedSegments && roundTableRenderer) {
        animData.affectedSegments.forEach((segmentIndex) => {
          if (segmentIndex >= 0 && segmentIndex < 8) {
            roundTableRenderer.highlightSegment(segmentIndex, 'danger');
          }
        });
        // Clear after 2 seconds
        setTimeout(() => {
          if (roundTableRenderer) {
            roundTableRenderer.clearHighlights();
          }
        }, 2000);
      }
      console.log('[Projector] Explosion blast animation');
      break;

    case 'HIGHLIGHT_SEGMENT':
      // Highlight a specific segment (Memory Jousting sequence display)
      if (animData && animData.segmentIndex !== undefined && roundTableRenderer) {
        const highlightType = animData.highlightType || 'active';
        roundTableRenderer.highlightSegment(animData.segmentIndex, highlightType);
      }
      console.log('[Projector] Highlighted segment', animData?.segmentIndex);
      break;

    case 'CLEAR_SEGMENT':
      // Clear highlight from a specific segment
      if (animData && animData.segmentIndex !== undefined && roundTableRenderer) {
        // Clear specific segment by re-highlighting with 'default' type
        const segment = roundTableRenderer.segments[animData.segmentIndex];
        if (segment && segment.path) {
          segment.path.classList.remove('segment-active', 'segment-danger', 'segment-safe');
        }
      }
      console.log('[Projector] Cleared segment', animData?.segmentIndex);
      break;

    case 'SPELL_NODE':
      // Highlight segment as spell node
      if (animData && animData.segmentIndex !== undefined && roundTableRenderer) {
        roundTableRenderer.highlightSegment(animData.segmentIndex, 'active');
      }
      console.log('[Projector] Spell node at segment', animData?.segmentIndex);
      break;

    case 'SPELL_CONNECTION':
      // Show connection between two segments for spell pattern
      if (animData && animData.fromSegment !== undefined && animData.toSegment !== undefined && roundTableRenderer) {
        // Highlight both segments
        roundTableRenderer.highlightSegment(animData.fromSegment, 'active');
        roundTableRenderer.highlightSegment(animData.toSegment, 'active');
      }
      console.log('[Projector] Spell connection from', animData?.fromSegment, 'to', animData?.toSegment);
      break;

    default:
      console.warn('[Projector] Unknown animation type:', type);
  }
}

/**
 * Handle round results to display answer line
 */
function handleRoundResults(data) {
  if (!roundTableRenderer) return;

  const { correctAnswer, minValue, maxValue, submissions, results } = data;
  
  console.log('[Projector] Displaying answer line with results');

  // Build submissions array for answer line
  const submissionData = submissions.map(([playerId, submission]) => {
    const result = results.find(r => r.playerId === playerId);
    return {
      playerId,
      value: submission.value,
      playerName: result ? result.playerName : 'Unknown'
    };
  });

  // Display answer line
  roundTableRenderer.displayAnswerLine(
    minValue,
    maxValue,
    submissionData,
    correctAnswer
  );

  // Clear answer line after 8 seconds
  setTimeout(() => {
    if (roundTableRenderer) {
      roundTableRenderer.clearAnswerLine();
    }
  }, 8000);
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

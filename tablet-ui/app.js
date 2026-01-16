/**
 * Tablet Player UI
 * Browser-based client for player interaction
 */

import { CLIENT_EVENTS, SERVER_EVENTS } from './events.js';

let ws = null;
let playerId = null;
let playerName = null;
let currentQuestion = null;
let myResult = null;
let resultTimeout = null;  // Track timeout for auto-clearing result screen
let isEliminated = false;  // Track if player is eliminated

// DOM Elements
const screenConnect = document.getElementById('screen-connect');
const screenWaiting = document.getElementById('screen-waiting');
const screenAnswer = document.getElementById('screen-answer');
const screenSubmitted = document.getElementById('screen-submitted');
const screenResult = document.getElementById('screen-result');
const screenFinal = document.getElementById('screen-final');

const playerNameInput = document.getElementById('player-name-input');
const serverIpInput = document.getElementById('server-ip-input');
const btnConnect = document.getElementById('btn-connect');
const connectStatus = document.getElementById('connect-status');

const answerSlider = document.getElementById('answer-slider');
const answerValue = document.getElementById('answer-value');
const btnSubmit = document.getElementById('btn-submit');
const btnDecrease = document.getElementById('btn-decrease');
const btnDecreaseSmall = document.getElementById('btn-decrease-small');
const btnIncrease = document.getElementById('btn-increase');
const btnIncreaseSmall = document.getElementById('btn-increase-small');

/**
 * Initialize
 */
function init() {
  btnConnect.addEventListener('click', handleConnect);
  
  // Slider controls
  answerSlider.addEventListener('input', updateSliderValue);
  btnDecrease.addEventListener('click', () => adjustValue(-10));
  btnDecreaseSmall.addEventListener('click', () => adjustValue(-1));
  btnIncrease.addEventListener('click', () => adjustValue(1));
  btnIncreaseSmall.addEventListener('click', () => adjustValue(10));
  
  btnSubmit.addEventListener('click', handleSubmitAnswer);

  // Allow Enter key to connect
  playerNameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleConnect();
  });
  serverIpInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleConnect();
  });
}

/**
 * Show a specific screen
 */
function showScreen(screenName) {
  [screenConnect, screenWaiting, screenAnswer, screenSubmitted, screenResult, screenFinal].forEach(s => {
    s.classList.remove('active');
  });

  switch (screenName) {
    case 'connect':
      screenConnect.classList.add('active');
      break;
    case 'waiting':
      screenWaiting.classList.add('active');
      break;
    case 'answer':
      screenAnswer.classList.add('active');
      break;
    case 'submitted':
      screenSubmitted.classList.add('active');
      break;
    case 'result':
      screenResult.classList.add('active');
      break;
    case 'final':
      screenFinal.classList.add('active');
      break;
  }
}

/**
 * Connect to server
 */
function handleConnect() {
  const name = playerNameInput.value.trim();
  const serverIp = serverIpInput.value.trim();

  if (!name) {
    connectStatus.textContent = 'Please enter your name';
    connectStatus.className = 'status-message error';
    return;
  }

  playerName = name;

  connectStatus.textContent = 'Connecting...';
  connectStatus.className = 'status-message info';

  const wsUrl = `ws://${serverIp}:8080`;
  
  try {
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('Connected to server');
      
      // Send connection message
      const deviceId = `device_${Date.now()}`;
      ws.send(JSON.stringify({
        type: CLIENT_EVENTS.PLAYER_CONNECT,
        payload: {
          playerName: playerName,
          deviceId: deviceId
        }
      }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        handleServerMessage(message);
      } catch (error) {
        console.error('Error handling message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      connectStatus.textContent = 'Connection failed - check server IP and network';
      connectStatus.className = 'status-message error';
    };

    ws.onclose = (event) => {
      console.log('WebSocket closed:', event.code, event.reason);
      // Only show disconnect screen if we have a playerId (were connected)
      // and we're not already on the connect screen
      const currentScreen = document.querySelector('.screen.active');
      const isOnConnectScreen = currentScreen && currentScreen.id === 'screen-connect';
      
      if (playerId && !isOnConnectScreen) {
        setTimeout(() => {
          showScreen('connect');
          connectStatus.textContent = 'Connection lost - please reconnect';
          connectStatus.className = 'status-message error';
        }, 100);
      }
      
      ws = null;
      playerId = null;
    };

  } catch (error) {
    console.error('Failed to connect:', error);
    connectStatus.textContent = 'Invalid server address';
    connectStatus.className = 'status-message error';
  }
}

/**
 * Handle messages from server
 */
function handleServerMessage(message) {
  const { type, payload } = message;
  console.log('Server message:', type, payload);

  switch (type) {
    case SERVER_EVENTS.CONNECTION_ACK:
      handleConnectionAck(payload);
      break;

    case SERVER_EVENTS.GAME_STATE_UPDATE:
      handleGameStateUpdate(payload);
      break;

    case SERVER_EVENTS.QUESTION_START:
      handleQuestionStart(payload);
      break;

    case SERVER_EVENTS.ROUND_RESULTS:
      handleRoundResults(payload);
      break;

    case SERVER_EVENTS.GAME_END:
      handleGameEnd(payload);
      break;

    case SERVER_EVENTS.SESSION_ENDED:
      handleSessionEnded(payload);
      break;

    case SERVER_EVENTS.ERROR:
      console.error('Server error:', payload.message);
      // Show error to user
      if (payload.message.includes('Eliminated')) {
        // Player tried to submit but is eliminated
        console.log('Eliminated player attempted to submit');
        isEliminated = true;  // Mark as eliminated
        btnSubmit.disabled = true;  // Disable submit button
        showScreen('waiting');
        document.getElementById('waiting-text').textContent = 'You have been eliminated. Watching remaining players...';
      } else if (payload.message.includes('Maximum')) {
        connectStatus.textContent = payload.message;
        connectStatus.className = 'status-message error';
        showScreen('connect');
      } else {
        alert(payload.message);
      }
      break;
  }
}

/**
 * Handle connection acknowledgment
 */
function handleConnectionAck(payload) {
  playerId = payload.playerId;
  playerName = payload.playerName;
  isEliminated = false;  // Reset elimination status on connection
  
  console.log(`Connected as ${playerName} (${playerId})`);
  
  document.getElementById('player-display-name').textContent = playerName;
  showScreen('waiting');
}

/**
 * Handle game state updates
 */
function handleGameStateUpdate(payload) {
  const { state, currentRound, totalRounds } = payload;

  if (state === 'LOBBY') {
    // Reset elimination status when new game starts
    isEliminated = false;
    showScreen('waiting');
    document.getElementById('waiting-text').textContent = 'Waiting for game to start...';
  }
}

/**
 * Handle question start
 */
function handleQuestionStart(payload) {
  console.log('Question start received:', payload);
  currentQuestion = payload;
  
  // Clear any pending result screen timeout
  if (resultTimeout) {
    clearTimeout(resultTimeout);
    resultTimeout = null;
  }
  
  const { roundNumber, question } = payload;
  
  // Always show the question - the server will reject submission if player is eliminated
  // This allows eliminated players to still see what's happening
  document.getElementById('answer-round').textContent = roundNumber;
  document.getElementById('answer-question').textContent = question.text;
  document.getElementById('answer-range-min').textContent = question.minValue;
  document.getElementById('answer-range-max').textContent = question.maxValue;
  document.getElementById('answer-unit').textContent = question.unit;
  document.getElementById('answer-value-unit').textContent = question.unit;

  // Configure slider
  answerSlider.min = question.minValue;
  answerSlider.max = question.maxValue;
  answerSlider.value = Math.floor((question.minValue + question.maxValue) / 2);
  updateSliderValue();

  btnSubmit.disabled = false;
  showScreen('answer');
}

/**
 * Update slider value display
 */
function updateSliderValue() {
  const value = parseInt(answerSlider.value);
  answerValue.textContent = value;
}

/**
 * Adjust slider value by increment
 */
function adjustValue(increment) {
  const currentValue = parseInt(answerSlider.value);
  const minValue = parseInt(answerSlider.min);
  const maxValue = parseInt(answerSlider.max);
  
  let newValue = currentValue + increment;
  newValue = Math.max(minValue, Math.min(maxValue, newValue));
  
  answerSlider.value = newValue;
  updateSliderValue();
}

/**
 * Submit answer
 */
function handleSubmitAnswer() {
  const value = parseInt(answerSlider.value);
  const minValue = parseInt(answerSlider.min);
  const maxValue = parseInt(answerSlider.max);
  
  // Client-side validation
  if (value < minValue || value > maxValue) {
    alert(`Answer must be between ${minValue} and ${maxValue}`);
    return;
  }
  
  try {
    ws.send(JSON.stringify({
      type: CLIENT_EVENTS.SUBMIT_ANSWER,
      payload: {
        playerId: playerId,
        value: value,
        timestamp: Date.now()
      }
    }));

    btnSubmit.disabled = true;
    
    document.getElementById('submitted-value-display').textContent = `${value} ${currentQuestion.question.unit}`;
    showScreen('submitted');
  } catch (error) {
    console.error('Failed to submit answer:', error);
    alert('Failed to submit answer. Please try again.');
  }
}

/**
 * Handle round results
 */
function handleRoundResults(payload) {
  console.log('Round results received:', payload);
  
  const { correctAnswer, safeSegment, results } = payload;
  
  // Clear any existing timeout first
  if (resultTimeout) {
    clearTimeout(resultTimeout);
    resultTimeout = null;
  }
  
  // Find my result
  myResult = results.find(r => r.playerId === playerId);
  
  if (myResult) {
    document.getElementById('result-title').textContent = 
      myResult.isSafe ? '✓ YOU ARE SAFE!' : '✗ YOU ARE BURNED!';
    
    const resultBadge = document.getElementById('result-badge');
    resultBadge.textContent = myResult.isSafe ? '✓ SAFE' : '✗ BURNED';
    resultBadge.className = `result-badge ${myResult.isSafe ? 'safe' : 'burned'}`;
    
    document.getElementById('result-your-answer').textContent = 
      `${myResult.submittedValue} ${currentQuestion.question.unit}`;
    document.getElementById('result-correct-answer').textContent = 
      `${correctAnswer} ${currentQuestion.question.unit}`;
    document.getElementById('result-safe-segment').textContent = 
      `${safeSegment.min.toFixed(0)} - ${safeSegment.max.toFixed(0)} ${currentQuestion.question.unit}`;
    
    showScreen('result');
    
    // Auto-return to waiting after 5 seconds (will be cleared if game ends or new question starts)
    resultTimeout = setTimeout(() => {
      console.log('Result timeout - returning to waiting');
      showScreen('waiting');
      document.getElementById('waiting-text').textContent = 'Waiting for next round...';
      resultTimeout = null;
    }, 5000);
  } else {
    // Player didn't submit or not found in results
    console.warn('Player not found in round results');
    showScreen('waiting');
    document.getElementById('waiting-text').textContent = 'Waiting for next round...';
  }
}

/**
 * Handle game end
 */
function handleGameEnd(payload) {
  console.log('Game ended, showing final results');
  
  // Clear any pending timeouts that might interfere
  if (resultTimeout) {
    clearTimeout(resultTimeout);
    resultTimeout = null;
  }
  
  const { finalStandings } = payload;
  
  // Find my standing
  const myStanding = finalStandings.find(s => s.playerId === playerId);
  const myRank = finalStandings.findIndex(s => s.playerId === playerId) + 1;
  
  if (myStanding) {
    document.getElementById('final-rounds-survived').textContent = myStanding.roundsSurvived;
    
    const rankDisplay = document.getElementById('final-rank');
    rankDisplay.innerHTML = `<p class="rank-text">You finished <strong>#${myRank}</strong> out of ${finalStandings.length}</p>`;
  } else {
    // Player not found in standings (shouldn't happen, but handle it)
    console.warn('Player not found in final standings');
    document.getElementById('final-rounds-survived').textContent = '0';
    document.getElementById('final-rank').innerHTML = '<p class="rank-text">Results unavailable</p>';
  }
  
  // Always show final screen
  showScreen('final');
}

/**
 * Handle session ended
 */
function handleSessionEnded(payload) {
  // Clear any pending timeouts
  if (resultTimeout) {
    clearTimeout(resultTimeout);
    resultTimeout = null;
  }
  
  // Reset state first
  playerId = null;
  playerName = null;
  currentQuestion = null;
  myResult = null;
  isEliminated = false;
  
  // Show connection screen with message
  connectStatus.textContent = 'Session ended by host. Please reconnect.';
  connectStatus.className = 'status-message info';
  showScreen('connect');
  
  // Close WebSocket connection after showing message
  if (ws) {
    ws.close();
    ws = null;
  }
}

// Initialize when DOM is ready
init();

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
let countdownInterval = null;  // Countdown timer interval
let reconnectAttempts = 0;
let reconnectDelay = 2000;

// Audio context for sound effects
const audioContext = new (window.AudioContext || window.webkitAudioContext)();

// Sound effect functions
function playSound(frequency, duration, type = 'sine') {
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();
  
  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  
  oscillator.frequency.value = frequency;
  oscillator.type = type;
  
  gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
  
  oscillator.start(audioContext.currentTime);
  oscillator.stop(audioContext.currentTime + duration);
}

function playConnectSound() {
  playSound(523.25, 0.2);  // C5
  setTimeout(() => playSound(659.25, 0.3), 100);  // E5
}

function playSubmitSound() {
  playSound(440, 0.15);  // A4
}

function playSafeSound() {
  playSound(523.25, 0.2);  // C5
  setTimeout(() => playSound(659.25, 0.2), 100);  // E5
  setTimeout(() => playSound(783.99, 0.3), 200);  // G5
}

function playBurnedSound() {
  playSound(200, 0.5, 'sawtooth');
}

function playTickSound() {
  playSound(800, 0.05);
}

function playWarningSound() {
  playSound(300, 0.1, 'square');
}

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
      stopCountdown();
      
      const currentScreen = document.querySelector('.screen.active');
      const isOnConnectScreen = currentScreen && currentScreen.id === 'screen-connect';
      
      if (playerId && !isOnConnectScreen) {
        // Attempt reconnection
        if (reconnectAttempts < 3) {
          reconnectAttempts++;
          connectStatus.textContent = `Connection lost. Reconnecting... (${reconnectAttempts}/3)`;
          connectStatus.className = 'status-message warning';
          
          setTimeout(() => {
            handleConnect();
          }, reconnectDelay);
        } else {
          connectStatus.textContent = 'Connection lost. Please refresh and reconnect.';
          connectStatus.className = 'status-message error';
          showScreen('connect');
        }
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
  reconnectAttempts = 0;  // Reset reconnect counter on successful connection
  
  console.log(`Connected as ${playerName} (${playerId})`);
  
  playConnectSound();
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
  
  const { roundNumber, question, timeLimit } = payload;
  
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
  
  // Start countdown timer if time limit exists
  if (timeLimit) {
    startCountdown(timeLimit);
  } else {
    document.getElementById('countdown-timer').style.display = 'none';
  }
  
  showScreen('answer');
}

/**
 * Start countdown timer
 */
function startCountdown(timeLimit) {
  stopCountdown();
  
  const timerDisplay = document.getElementById('timer-seconds');
  const timerCircle = document.querySelector('.timer-circle');
  const countdownElement = document.getElementById('countdown-timer');
  
  countdownElement.style.display = 'block';
  
  let remainingTime = timeLimit;
  const updateTimer = () => {
    const seconds = Math.ceil(remainingTime / 1000);
    timerDisplay.textContent = seconds;
    
    // Add warning class when 10 seconds left
    if (remainingTime <= 10000 && remainingTime > 9000) {
      timerCircle.classList.add('warning');
      playWarningSound();
    }
    
    // Play tick sound every second when under 10 seconds
    if (remainingTime <= 10000 && remainingTime % 1000 < 100) {
      playTickSound();
    }
    
    remainingTime -= 100;
    
    if (remainingTime < 0) {
      stopCountdown();
      // Auto-submit if not already submitted
      if (!myResult) {
        handleSubmitAnswer();
      }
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
  const timerCircle = document.querySelector('.timer-circle');
  if (timerCircle) {
    timerCircle.classList.remove('warning');
  }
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
    stopCountdown();
    playSubmitSound();
    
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
  
  // Find my result - check if I submitted an answer
  myResult = results.find(r => r.playerId === playerId);
  
  if (myResult) {
    // Play sound effect based on result
    if (myResult.isSafe) {
      playSafeSound();
    } else {
      playBurnedSound();
      isEliminated = true;  // Track elimination
    }
    
    document.getElementById('result-title').textContent = 
      myResult.isSafe ? 'YOU ARE SAFE!' : 'YOU ARE BURNED!';
    
    const resultBadge = document.getElementById('result-badge');
    resultBadge.textContent = myResult.isSafe ? 'SAFE' : 'BURNED';
    resultBadge.className = `result-badge ${myResult.isSafe ? 'safe' : 'burned'}`;
    
    document.getElementById('result-your-answer').textContent = 
      `${myResult.submittedValue} ${currentQuestion.question.unit}`;
    document.getElementById('result-correct-answer').textContent = 
      `${correctAnswer} ${currentQuestion.question.unit}`;
    document.getElementById('result-safe-segment').textContent = 
      `${safeSegment.min.toFixed(0)} - ${safeSegment.max.toFixed(0)} ${currentQuestion.question.unit}`;
    
    showScreen('result');
  } else {
    // Player was eliminated or didn't submit - show waiting screen
    console.log('Player did not submit or was already eliminated');
    if (isEliminated) {
      document.getElementById('waiting-text').textContent = 'You have been eliminated. Watching remaining rounds...';
    } else {
      document.getElementById('waiting-text').textContent = 'Waiting for next round...';
    }
    showScreen('waiting');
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

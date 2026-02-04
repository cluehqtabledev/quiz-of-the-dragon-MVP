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

// Break phase tracking
let currentCoins = 0;
let bankTotal = 0;
let availableHints = [];
let availableSabotages = [];
let activeHints = [];
let activePlayers = [];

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
const screenRole = document.getElementById('screen-role');
const screenBreak = document.getElementById('screen-break');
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

// ============================================
// SABOTAGE UTILITY FUNCTIONS
// ============================================

/**
 * Check if player is currently frozen by sabotage
 * @returns {boolean} True if frozen, false otherwise
 */
function checkForFreezeSabotage() {
  // For now, return false - sabotage system will be integrated later
  // This prevents the ReferenceError and allows games to function
  return false;
}

/**
 * Check if player has scramble sabotage active
 * @returns {boolean} True if scrambled, false otherwise
 */
function checkForScrambleSabotage() {
  return false;
}

/**
 * Apply visual effects for active sabotages
 */
function updateSabotageEffects() {
  // Placeholder for future sabotage visual effects
}

// ============================================
// INITIALIZATION
// ============================================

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
  
  // Memory Jousting controls
  const memorySegmentBtns = document.querySelectorAll('.segment-btn');
  memorySegmentBtns.forEach((btn, index) => {
    btn.addEventListener('click', () => handleMemorySegmentClick(index));
  });
  
  const btnMemorySubmit = document.getElementById('btn-memory-submit');
  if (btnMemorySubmit) {
    btnMemorySubmit.addEventListener('click', handleMemorySubmit);
  }
  
  // Holy Hand Grenade controls
  const btnPassGrenade = document.getElementById('btn-pass-grenade');
  if (btnPassGrenade) {
    btnPassGrenade.addEventListener('click', handlePassGrenade);
  }
  
  // Spell Weaving controls
  const spellSegmentBtns = document.querySelectorAll('.spell-segment-btn');
  spellSegmentBtns.forEach((btn, index) => {
    btn.addEventListener('click', () => handleSpellSegmentClick(index));
  });
  
  const btnSpellSubmit = document.getElementById('btn-spell-submit');
  if (btnSpellSubmit) {
    btnSpellSubmit.addEventListener('click', handleSpellSubmit);
  }
}

/**
 * Show a specific screen
 */
function showScreen(screenName) {
  const screenMemory = document.getElementById('screen-memory-jousting');
  const screenGrenade = document.getElementById('screen-grenade');
  const screenSpell = document.getElementById('screen-spell');
  
  [screenConnect, screenWaiting, screenRole, screenBreak, screenAnswer, screenSubmitted, screenResult, screenFinal, screenMemory, screenGrenade, screenSpell].forEach(s => {
    if (s) s.classList.remove('active');
  });

  switch (screenName) {
    case 'connect':
      screenConnect.classList.add('active');
      break;
    case 'waiting':
      screenWaiting.classList.add('active');
      break;
    case 'role':
      screenRole.classList.add('active');
      break;
    case 'break':
      screenBreak.classList.add('active');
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
    case 'screen-memory-jousting':
      if (screenMemory) screenMemory.classList.add('active');
      break;
    case 'screen-grenade':
      if (screenGrenade) screenGrenade.classList.add('active');
      break;
    case 'screen-spell':
      if (screenSpell) screenSpell.classList.add('active');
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

    case SERVER_EVENTS.SESSION_STATE_UPDATE:
      handleSessionStateUpdate(payload);
      break;

    case SERVER_EVENTS.ROLE_REVEAL:
      handleRoleReveal(payload);
      break;

    case SERVER_EVENTS.MINIGAME_START:
      handleMinigameStart(payload);
      break;

    case SERVER_EVENTS.QUESTION_START:
      handleQuestionStart(payload);
      break;

    case SERVER_EVENTS.ROUND_RESULTS:
      handleRoundResults(payload);
      break;

    case SERVER_EVENTS.MINIGAME_END:
      handleMinigameEnd(payload);
      break;

    case SERVER_EVENTS.BREAK_START:
      handleBreakStart(payload);
      break;

    case SERVER_EVENTS.BREAK_END:
      handleBreakEnd(payload);
      break;

    case SERVER_EVENTS.COINS_AWARDED:
      handleCoinsAwarded(payload);
      break;

    case SERVER_EVENTS.BANK_UPDATE:
      // Update coin displays if on break screen
      if (payload.playerBalances && payload.playerBalances[playerId] !== undefined) {
        currentCoins = payload.playerBalances[playerId];
        const coinsElement = document.getElementById('break-coins');
        if (coinsElement) {
          coinsElement.textContent = currentCoins;
        }
      }
      if (payload.bankTotal !== undefined) {
        bankTotal = payload.bankTotal;
        const bankElement = document.getElementById('break-bank');
        if (bankElement) {
          bankElement.textContent = bankTotal;
        }
      }
      break;

    case SERVER_EVENTS.GAME_END:
      handleGameEnd(payload);
      break;

    case SERVER_EVENTS.SESSION_ENDED:
      handleSessionEnded(payload);
      break;

    case SERVER_EVENTS.PRIVATE_INFO:
      handlePrivateInfo(payload);
      break;
    
    case SERVER_EVENTS.ANIMATION_TRIGGER:
      handleAnimationTrigger(payload);
      break;

    case SERVER_EVENTS.ERROR:
      console.error('Server error:', payload.message);
      // Show error to user
      if (payload.message && payload.message.includes('Eliminated')) {
        // Player tried to submit but is eliminated
        console.log('Eliminated player attempted to submit');
        isEliminated = true;  // Mark as eliminated
        btnSubmit.disabled = true;  // Disable submit button
        showScreen('waiting');
        document.getElementById('waiting-text').textContent = 'You have been eliminated. Watching remaining players...';
      } else if (payload.message && payload.message.includes('Maximum')) {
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
  const { state, currentRound, totalRounds, type, gameId, breakTimeRemaining } = payload;
  
  console.log('[handleGameStateUpdate] payload:', { state, type, gameId });

  // Handle break countdown timer updates
  if (breakTimeRemaining !== undefined) {
    const minutes = Math.floor(breakTimeRemaining / 60);
    const seconds = breakTimeRemaining % 60;
    const breakMinutes = document.getElementById('break-minutes');
    const breakSeconds = document.getElementById('break-seconds');
    if (breakMinutes) breakMinutes.textContent = minutes;
    if (breakSeconds) breakSeconds.textContent = seconds.toString().padStart(2, '0');
    return;
  }

  // Check if this is a game-specific update
  if (type && gameId) {
    console.log('[handleGameStateUpdate] Routing to game handler for:', gameId);
    // Route to appropriate game handler based on gameId
    if (gameId === 'MEMORY_JOUSTING') {
      console.log('[handleGameStateUpdate] -> Memory Jousting');
      handleMemoryGameState(payload);
    } else if (gameId === 'HOLY_HAND_GRENADE') {
      console.log('[handleGameStateUpdate] -> Holy Hand Grenade');
      handleGrenadeGameState(payload);
    } else if (gameId === 'SPELL_WEAVING') {
      console.log('[handleGameStateUpdate] -> Spell Weaving');
      handleSpellGameState(payload);
    } else {
      console.warn('[handleGameStateUpdate] Unknown gameId:', gameId);
    }
    return;
  }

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
  
  // Check for SCRAMBLE_UI sabotage
  checkForScrambleSabotage();
  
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
  
  // Find the active screen's countdown timer
  const activeScreen = document.querySelector('.screen.active');
  if (!activeScreen) return;
  
  const countdownElement = activeScreen.querySelector('.countdown-timer');
  // Find timer display - search for any element with ID starting with 'timer-seconds'
  const timerDisplay = activeScreen.querySelector('[id^="timer-seconds"]');
  const timerCircle = activeScreen.querySelector('.timer-circle');
  
  if (!countdownElement || !timerDisplay) return;
  
  countdownElement.style.display = 'block';
  
  let remainingTime = timeLimit;
  const updateTimer = () => {
    const seconds = Math.ceil(remainingTime / 1000);
    timerDisplay.textContent = seconds;
    
    // Add warning class when 10 seconds left
    if (remainingTime <= 10000 && remainingTime > 9000) {
      if (timerCircle) timerCircle.classList.add('warning');
      playWarningSound();
    }
    
    // Play tick sound every second when under 10 seconds
    if (remainingTime <= 10000 && remainingTime % 1000 < 100) {
      playTickSound();
    }
    
    remainingTime -= 100;
    
    if (remainingTime < 0) {
      stopCountdown();
      // Auto-submit if not already submitted AND if we have an active question (Quiz of Dragon)
      if (!myResult && currentQuestion && currentQuestion.question) {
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
  // Hide all countdown timer instances across all screens
  const timerElements = document.querySelectorAll('.countdown-timer');
  timerElements.forEach(timer => {
    timer.style.display = 'none';
  });
  const timerCircles = document.querySelectorAll('.timer-circle');
  timerCircles.forEach(circle => {
    circle.classList.remove('warning');
  });
}

/**
 * Update timer display with server time (for synchronized countdowns)
 */
function updateTimerDisplay(timeRemainingMs) {
  const activeScreen = document.querySelector('.screen.active');
  if (!activeScreen) return;
  
  const countdownElement = activeScreen.querySelector('.countdown-timer');
  const timerDisplay = activeScreen.querySelector('[id^="timer-seconds"]');
  const timerCircle = activeScreen.querySelector('.timer-circle');
  
  if (!countdownElement || !timerDisplay) return;
  
  // Show timer
  countdownElement.style.display = 'block';
  
  // Update display
  const seconds = Math.ceil(timeRemainingMs / 1000);
  timerDisplay.textContent = seconds;
  
  // Add warning class when 10 seconds left
  if (timerCircle) {
    if (timeRemainingMs <= 10000) {
      timerCircle.classList.add('warning');
    } else {
      timerCircle.classList.remove('warning');
    }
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
    
    if (currentQuestion && currentQuestion.question && currentQuestion.question.unit) {
      document.getElementById('submitted-value-display').textContent = `${value} ${currentQuestion.question.unit}`;
    } else {
      document.getElementById('submitted-value-display').textContent = value;
    }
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
    
    // Display distance feedback (Phase 4 requirement)
    if (myResult.distance !== undefined && myResult.distancePercentage !== undefined) {
      const distanceElement = document.getElementById('result-distance');
      if (distanceElement) {
        distanceElement.textContent = 
          `Distance from correct: ${myResult.distance.toFixed(1)} (${myResult.distancePercentage}% off)`;
        distanceElement.style.display = 'block';
      }
    }
    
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
 * Handle session state update (Phase 4)
 */
function handleSessionStateUpdate(payload) {
  console.log('Session state update:', payload);
  // Update waiting screen info if on waiting screen
  const { state, elapsedTime, currentMiniGame, bankTotal, activePlayers: players } = payload;
  
  // Store active players list for sabotage targeting
  if (players) {
    activePlayers = players;
  }
  
  const waitingText = document.getElementById('waiting-text');
  if (state === 'LOBBY') {
    waitingText.textContent = 'Waiting for session to begin...';
  } else if (state === 'PLAYING') {
    waitingText.textContent = `Playing: ${currentMiniGame || 'Loading game...'}`;
  } else if (state === 'BREAK') {
    waitingText.textContent = 'Break time - Get ready for the next game!';
  }
}

/**
 * Handle role reveal (Phase 4)
 */
function handleRoleReveal(payload) {
  console.log('Role revealed:', payload);
  const { role, description } = payload;
  
  // Show role reveal screen
  showScreen('role');
  
  const roleTitle = document.getElementById('role-title');
  const roleName = document.getElementById('role-name');
  const roleDescription = document.getElementById('role-description');
  const roleIcon = document.getElementById('role-icon');
  const roleCard = document.getElementById('role-card');
  
  if (role === 'BLACK_KNIGHT') {
    roleTitle.textContent = 'SECRET ROLE ASSIGNED';
    roleName.textContent = 'Black Knight';
    roleDescription.textContent = description || 'You will secretly see the correct answers during the game. Use this knowledge wisely!';
    roleIcon.textContent = '⚔️';
    roleCard.style.background = 'linear-gradient(135deg, #1a1a1a 0%, #4a0000 100%)';
  } else {
    roleTitle.textContent = 'Your Role';
    roleName.textContent = 'Noble Knight';
    roleDescription.textContent = description || 'Answer questions to the best of your ability. Work together to fill the bank!';
    roleIcon.textContent = '🛡️';
    roleCard.style.background = 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)';
  }
  
  // Auto-accept role after 5 seconds
  setTimeout(() => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: CLIENT_EVENTS.ACCEPT_ROLE,
        payload: { playerId, accepted: true }
      }));
      
      // Return to waiting screen
      showScreen('waiting');
      document.getElementById('waiting-text').textContent = 'Waiting for all players to accept their roles...';
    }
  }, 5000);
}

/**
 * Handle mini-game start (Phase 4)
 */
function handleMinigameStart(payload) {
  console.log('Mini-game started:', payload);
  const { gameId, gameName } = payload;
  
  // Show waiting screen with game name
  showScreen('waiting');
  document.getElementById('waiting-text').textContent = `Starting: ${gameName}`;
}

/**
 * Handle mini-game end (Phase 4)
 */
function handleMinigameEnd(payload) {
  console.log('Mini-game ended:', payload);
  const { gameId, finalStats } = payload;
  
  // Show waiting screen
  showScreen('waiting');
  document.getElementById('waiting-text').textContent = 'Game complete! Results on projector...';
}

/**
 * Handle break start (Phase 4)
 */
function handleBreakStart(payload) {
  console.log('Break started:', payload);
  const { duration, bankTotal: bank, playerBalances, availableHints: hints, availableSabotages: sabotages } = payload;
  
  // Store data
  currentCoins = playerBalances?.[playerId] || 0;
  bankTotal = bank || 0;
  availableHints = hints || [];
  availableSabotages = sabotages || [];
  
  showScreen('break');
  
  // Update coin displays
  document.getElementById('break-coins').textContent = currentCoins;
  document.getElementById('break-bank').textContent = bankTotal;
  
  // Populate hints list
  const hintsList = document.getElementById('hints-list');
  hintsList.innerHTML = '';
  if (Array.isArray(availableHints)) {
    availableHints.forEach(hint => {
    const hintItem = document.createElement('div');
    hintItem.className = 'purchase-item';
    hintItem.innerHTML = `
      <div class="item-info">
        <div class="item-name">${hint.name}</div>
        <div class="item-description">${hint.description}</div>
      </div>
      <button class="btn-purchase" data-type="hint" data-hint-type="${hint.type}" data-cost="${hint.cost}">
        ${hint.cost} 🪙
      </button>
    `;
    hintsList.appendChild(hintItem);
    });
  }
  
  // Populate sabotages list
  const sabotagesList = document.getElementById('sabotages-list');
  sabotagesList.innerHTML = '';
  if (Array.isArray(availableSabotages)) {
    availableSabotages.forEach(sabotage => {
    const sabotageItem = document.createElement('div');
    sabotageItem.className = 'purchase-item';
    sabotageItem.innerHTML = `
      <div class="item-info">
        <div class="item-name">${sabotage.name}</div>
        <div class="item-description">${sabotage.description}</div>
      </div>
      <button class="btn-purchase" data-type="sabotage" data-sabotage-type="${sabotage.type}" data-cost="${sabotage.cost}" data-requires-target="${sabotage.requiresTarget}">
        ${sabotage.cost} 🪙
      </button>
    `;
    sabotagesList.appendChild(sabotageItem);
    });
  }
  
  // Add click handlers for purchase buttons
  document.querySelectorAll('.btn-purchase').forEach(btn => {
    btn.addEventListener('click', handlePurchaseClick);
  });
  
  // Start break countdown
  let remainingMs = duration;
  const breakInterval = setInterval(() => {
    remainingMs -= 1000;
    
    if (remainingMs <= 0) {
      clearInterval(breakInterval);
      return;
    }
    
    const minutes = Math.floor(remainingMs / 60000);
    const seconds = Math.floor((remainingMs % 60000) / 1000);
    
    document.getElementById('break-minutes').textContent = minutes;
    document.getElementById('break-seconds').textContent = seconds.toString().padStart(2, '0');
  }, 1000);
  
  // Initial display
  const minutes = Math.floor(duration / 60000);
  const seconds = Math.floor((duration % 60000) / 1000);
  document.getElementById('break-minutes').textContent = minutes;
  document.getElementById('break-seconds').textContent = seconds.toString().padStart(2, '0');
}

/**
 * Handle purchase button clicks
 */
function handlePurchaseClick(event) {
  const btn = event.target;
  const type = btn.dataset.type;
  const cost = parseInt(btn.dataset.cost);
  
  // Check if player has enough coins
  if (currentCoins < cost) {
    alert(`Not enough coins! You have ${currentCoins} 🪙, need ${cost} 🪙`);
    return;
  }
  
  if (type === 'hint') {
    const hintType = btn.dataset.hintType;
    purchaseHint(hintType);
  } else if (type === 'sabotage') {
    const sabotageType = btn.dataset.sabotageType;
    const requiresTarget = btn.dataset.requiresTarget === 'true';
    
    if (requiresTarget) {
      selectTargetForSabotage(sabotageType);
    } else {
      activateSabotage(sabotageType, null);
    }
  }
}

/**
 * Purchase a hint
 */
function purchaseHint(hintType) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    alert('Not connected to server');
    return;
  }
  
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.PURCHASE_HINT,
    payload: {
      playerId,
      hintType
    }
  }));
  
  console.log('Purchased hint:', hintType);
}

/**
 * Activate a sabotage
 */
function activateSabotage(sabotageType, targetId) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    alert('Not connected to server');
    return;
  }
  
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.ACTIVATE_SABOTAGE,
    payload: {
      playerId,
      sabotageType,
      targetId
    }
  }));
  
  console.log('Activated sabotage:', sabotageType, 'on target:', targetId);
}

/**
 * Select target for sabotage
 */
function selectTargetForSabotage(sabotageType) {
  // Get list of other players from SESSION_STATE_UPDATE
  if (!activePlayers || activePlayers.length === 0) {
    alert('No other players available');
    return;
  }
  
  const otherPlayers = activePlayers.filter(p => p.id !== playerId);
  
  if (otherPlayers.length === 0) {
    alert('No other players to target');
    return;
  }
  
  // Create target selection dialog
  const targetList = otherPlayers.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
  const selection = prompt(`Select target player:\n${targetList}\n\nEnter number (1-${otherPlayers.length}):`);
  
  if (selection) {
    const index = parseInt(selection) - 1;
    if (index >= 0 && index < otherPlayers.length) {
      activateSabotage(sabotageType, otherPlayers[index].id);
    } else {
      alert('Invalid selection');
    }
  }
}

/**
 * Handle break end (Phase 4)
 */
function handleBreakEnd(payload) {
  console.log('Break ended');
  
  showScreen('waiting');
  document.getElementById('waiting-text').textContent = 'Break over! Next game starting...';
}

/**
 * Handle coins awarded (Phase 4)
 */
function handleCoinsAwarded(payload) {
  console.log('Coins awarded:', payload);
  const { playerId: awardedTo, amount, reason, banked } = payload;
  
  // Only show choice to the player who earned coins
  if (awardedTo === playerId && !banked) {
    // Show coin choice UI
    showCoinChoiceDialog(amount, reason);
  } else {
    // Auto-banked or awarded to someone else
    console.log(`${banked ? 'Auto-banked' : 'Awarded'} ${amount} coins: ${reason}`);
  }
}

/**
 * Show coin choice dialog (bank vs keep)
 */
function showCoinChoiceDialog(amount, reason) {
  const dialog = document.createElement('div');
  dialog.className = 'coin-choice-dialog';
  dialog.innerHTML = `
    <div class="coin-choice-content">
      <h3>You earned ${amount} coins!</h3>
      <p>${reason}</p>
      <p>Choose what to do with your coins:</p>
      <div class="coin-choice-buttons">
        <button class="btn-coin-choice btn-bank" data-choice="bank">
          🏦 Bank All<br><small>Add to shared bank</small>
        </button>
        <button class="btn-coin-choice btn-keep" data-choice="keep">
          💰 Keep All<br><small>Add to your balance</small>
        </button>
      </div>
    </div>
  `;
  
  document.body.appendChild(dialog);
  
  // Add click handlers
  dialog.querySelectorAll('.btn-coin-choice').forEach(btn => {
    btn.addEventListener('click', () => {
      const choice = btn.dataset.choice;
      sendCoinChoice(amount, choice);
      document.body.removeChild(dialog);
    });
  });
}

/**
 * Send coin choice to server
 */
function sendCoinChoice(amount, choice) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    console.error('Cannot send coin choice: not connected');
    return;
  }
  
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.CHOOSE_COIN_DESTINATION,
    payload: {
      playerId,
      amount,
      destination: choice // 'bank' or 'keep'
    }
  }));
  
  console.log(`Sent coin choice: ${choice} ${amount} coins`);
}

/**
 * Handle game end (Phase 2 backward compatibility, mostly unused in Phase 4)
 */
function handleGameEnd(payload) {
  console.log('Game ended (Phase 2 event):', payload);
  
  // Clear any pending timeouts that might interfere
  if (resultTimeout) {
    clearTimeout(resultTimeout);
    resultTimeout = null;
  }
  
  // Phase 4: Handle new payload structure
  if (payload.finalStats) {
    // Phase 4 format with final standings
    const { finalStats } = payload;
    const { finalStandings, bankTotal, gamesPlayed } = finalStats;
    
    if (finalStandings && finalStandings.length > 0) {
      const myStanding = finalStandings.find(s => s.playerId === playerId);
      const myRank = finalStandings.findIndex(s => s.playerId === playerId) + 1;
      
      if (myStanding) {
        // Show final results screen
        document.getElementById('final-rounds-survived').textContent = `${myStanding.coins} coins earned`;
        const rankDisplay = document.getElementById('final-rank');
        rankDisplay.innerHTML = `<p class="rank-text">You finished <strong>#${myRank}</strong> out of ${finalStandings.length}</p>
          <p class="rank-text">Bank Total: <strong>${bankTotal} coins</strong></p>
          <p class="rank-text">Games Played: <strong>${gamesPlayed}</strong></p>`;
        
        showScreen('final');
        return;
      }
    }
    
    // Fallback if no standings
    showScreen('waiting');
    document.getElementById('waiting-text').textContent = 'Session complete! Check the projector for final results.';
    return;
  }
  
  // Phase 2 format (backward compatibility)
  const { finalStandings } = payload;
  
  if (!finalStandings) {
    console.warn('No finalStandings in payload');
    showScreen('waiting');
    document.getElementById('waiting-text').textContent = 'Game ended';
    return;
  }
  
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
 * Handle private info messages (hints, sabotages, notifications)
 */
function handlePrivateInfo(payload) {
  console.log('Private info received:', payload);
  const { message, detail, data } = payload;
  
  // Show notification
  if (message) {
    showNotification(message, detail || '');
  }
  
  // If data contains other submissions (PEEK_OTHERS), display them
  if (data) {
    console.log('Additional data:', data);
  }
}

/**
 * Show toast notification
 */
function showNotification(message, detail) {
  const notification = document.createElement('div');
  notification.className = 'toast-notification';
  notification.innerHTML = `
    <div class="toast-content">
      <div class="toast-message">${message}</div>
      ${detail ? `<div class="toast-detail">${detail}</div>` : ''}
    </div>
  `;
  
  document.body.appendChild(notification);
  
  // Animate in
  setTimeout(() => notification.classList.add('show'), 10);
  
  // Remove after 4 seconds
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => document.body.removeChild(notification), 300);
  }, 4000);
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

/**
 * Handle animation triggers from server
 */
function handleAnimationTrigger(payload) {
  const { type } = payload;
  
  switch (type) {
    case 'HIGHLIGHT_SEGMENT':
    case 'SPELL_NODE':
      // Memory Jousting or Spell Weaving sequence display
      if (payload.step && payload.totalSteps) {
        displayMemorySequence(payload.segmentIndex, payload.step, payload.totalSteps);
      }
      break;
    
    case 'SPELL_CONNECTION':
      // Spell Weaving connection drawing
      if (spellCtx && payload.fromSegment !== undefined && payload.toSegment !== undefined) {
        drawSpellConnection(payload.fromSegment, payload.toSegment);
      }
      break;
    
    case 'CLEAR_PATTERN':
      // Clear spell canvas
      if (spellCtx) {
        clearSpellCanvas();
      }
      break;
  }
}

// ============================================
// MEMORY JOUSTING HANDLERS
// ============================================

let memorySequence = [];
let playerSequenceInput = [];

/**
 * Handle memory game state updates
 */
function handleMemoryGameState(payload) {
  console.log('[Memory Game] State update:', JSON.stringify(payload));
  const { type } = payload;
  
  switch (type) {
    case 'INSTRUCTIONS':
      console.log('[Memory Game] INSTRUCTIONS');
      showScreen('waiting');
      const waitingMsg = document.getElementById('waiting-text');
      if (waitingMsg) {
        waitingMsg.textContent = payload.message || 'Get ready...';
      }
      break;
      
    case 'ROUND_START':
      console.log('[Memory Game] ROUND_START - Round', payload.round);
      stopCountdown();  // Stop any existing countdown
      showScreen('screen-memory-jousting');
      document.getElementById('memory-title').textContent = `Round ${payload.round}/${payload.maxRounds}`;
      document.getElementById('memory-instructions').textContent = payload.message;
      document.getElementById('memory-sequence-display').style.display = 'flex';
      document.getElementById('memory-input-grid').style.display = 'none';
      document.getElementById('btn-memory-submit').style.display = 'none';
      document.getElementById('memory-feedback').textContent = '';
      playerSequenceInput = [];
      break;
      
    case 'SEQUENCE_STEP':
      console.log('[Memory Game] SEQUENCE_STEP', payload.step, '/', payload.totalSteps);
      displayMemorySequence(payload.segmentIndex, payload.step, payload.totalSteps);
      break;
      
    case 'INPUT_PROMPT':
      console.log('[Memory Game] INPUT_PROMPT - showing input grid!');
      document.getElementById('memory-sequence-display').style.display = 'none';
      document.getElementById('memory-input-grid').style.display = 'grid';
      document.getElementById('btn-memory-submit').style.display = 'block';
      document.getElementById('memory-instructions').textContent = payload.message;
      
      // Start countdown timer
      if (payload.timeLimit) {
        console.log('[Memory Game] Starting timer:', payload.timeLimit);
        startCountdown(payload.timeLimit);
      }
      break;
      
    case 'ROUND_RESULTS':
      console.log('[Memory Game] ROUND_RESULTS');
      handleMemoryResults(payload);
      break;
      
    case 'FINAL_RESULTS':
      console.log('[Memory Game] FINAL_RESULTS');
      showScreen('waiting');
      const finalMsg = document.getElementById('waiting-text');
      if (finalMsg) {
        finalMsg.textContent = 'Game Complete! Check the projector for final results.';
      }
      stopCountdown();
      break;
      
    default:
      console.warn('[Memory Game] Unknown type:', type);
  }
}

/**
 * Display sequence animation
 */
function displayMemorySequence(segmentIndex, step, total) {
  const display = document.getElementById('memory-sequence-display');
  display.textContent = `${step}/${total}: Segment ${segmentIndex + 1}`;
  display.style.color = '#FFD700';
  
  // Flash effect
  setTimeout(() => {
    display.style.color = '#ffffff';
  }, 500);
}

/**
 * Handle memory segment button click
 */
function handleMemorySegmentClick(segmentIndex) {
  if (checkForFreezeSabotage()) return;
  
  playerSequenceInput.push(segmentIndex);
  
  // Visual feedback
  const buttons = document.querySelectorAll('.segment-btn');
  buttons[segmentIndex].classList.add('selected');
  
  // Update feedback
  document.getElementById('memory-feedback').textContent = 
    `Sequence: ${playerSequenceInput.map(s => s + 1).join(' → ')}`;
  
  playSubmitSound();
}

/**
 * Submit memory sequence
 */
function handleMemorySubmit() {
  if (checkForFreezeSabotage()) return;
  
  if (playerSequenceInput.length === 0) {
    document.getElementById('memory-feedback').textContent = 'Tap segments first!';
    return;
  }
  
  // Send submission
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.SUBMIT_SEQUENCE,
    payload: {
      playerId: playerId,
      sequence: playerSequenceInput,
      timestamp: Date.now()
    }
  }));
  
  // Disable buttons
  document.querySelectorAll('.segment-btn').forEach(btn => {
    btn.disabled = true;
    btn.style.opacity = '0.5';
  });
  document.getElementById('btn-memory-submit').disabled = true;
  document.getElementById('memory-feedback').textContent = 'Sequence submitted!';
  
  playSubmitSound();
}

/**
 * Handle memory results
 */
function handleMemoryResults(payload) {
  console.log('[Memory Game] Handling results:', payload);
  const { results } = payload;
  const myResults = results.find(r => r.playerId === playerId);
  
  // Make sure we're still showing the memory game screen
  showScreen('screen-memory-jousting');
  
  // Hide sequence display, keep input grid visible
  document.getElementById('memory-sequence-display').style.display = 'none';
  document.getElementById('memory-input-grid').style.display = 'grid';
  
  if (myResults) {
    const isCorrect = myResults.correct;
    const feedback = document.getElementById('memory-feedback');
    
    if (isCorrect) {
      feedback.textContent = `✓ Correct! +${myResults.points} points`;
      feedback.style.color = '#4CAF50';
      playSafeSound();
    } else {
      feedback.textContent = `✗ Wrong sequence`;
      feedback.style.color = '#ff6600';
      playBurnedSound();
    }
    feedback.style.display = 'block';
    feedback.style.fontSize = '1.5rem';
    feedback.style.fontWeight = 'bold';
  }
  
  // Reset for next round
  setTimeout(() => {
    playerSequenceInput = [];
    document.querySelectorAll('.segment-btn').forEach(btn => {
      btn.classList.remove('selected');
      btn.disabled = false;
      btn.style.opacity = '1';
    });
    document.getElementById('btn-memory-submit').disabled = false;
  }, 2000);
}

// ============================================
// HOLY HAND GRENADE HANDLERS
// ============================================

let currentGrenadeHolder = null;
let availableTargets = [];

/**
 * Handle grenade game state updates
 */
function handleGrenadeGameState(payload) {
  console.log('[Holy Hand Grenade] State update:', JSON.stringify(payload));
  const { type } = payload;
  
  switch (type) {
    case 'INSTRUCTIONS':
      console.log('[Holy Hand Grenade] INSTRUCTIONS');
      showScreen('waiting');
      const waitingMsgGrenade = document.getElementById('waiting-text');
      if (waitingMsgGrenade) {
        waitingMsgGrenade.textContent = payload.message || 'Get ready...';
      }
      break;
      
    case 'ROUND_START':
      console.log('[Holy Hand Grenade] ROUND_START - Round', payload.round);
      stopCountdown();  // Stop any existing countdown
      showScreen('screen-grenade');
      currentGrenadeHolder = payload.grenadeHolder;
      updateGrenadeDisplay(payload);
      
      // Timer will be updated by GRENADE_UPDATE messages from server
      // Show timer element but don't start local countdown
      const activeScreen = document.querySelector('.screen.active');
      if (activeScreen) {
        const countdownElement = activeScreen.querySelector('.countdown-timer');
        if (countdownElement) {
          countdownElement.style.display = 'block';
        }
      }
      break;
      
    case 'GRENADE_UPDATE':
      console.log('[Holy Hand Grenade] GRENADE_UPDATE - holder:', payload.grenadeHolderName);
      currentGrenadeHolder = payload.grenadeHolder;
      updateGrenadeDisplay(payload);
      
      // Update countdown timer with server's time
      if (payload.timeRemaining !== undefined) {
        updateTimerDisplay(payload.timeRemaining);
      }
      break;
      
    case 'EXPLOSION':
      console.log('[Holy Hand Grenade] EXPLOSION');
      handleGrenadeExplosion(payload);
      break;
      
    case 'ROUND_RESULTS':
      console.log('[Holy Hand Grenade] ROUND_RESULTS');
      handleGrenadeResults(payload);
      break;
      
    case 'FINAL_RESULTS':
      console.log('[Holy Hand Grenade] FINAL_RESULTS');
      showScreen('waiting');
      const finalMsgGrenade = document.getElementById('waiting-text');
      if (finalMsgGrenade) {
        finalMsgGrenade.textContent = 'Game Complete! Check the projector for final results.';
      }
      stopCountdown();
      break;
      
    default:
      console.warn('[Holy Hand Grenade] Unknown type:', type);
  }
}

/**
 * Update grenade display
 */
function updateGrenadeDisplay(payload) {
  const holderText = document.getElementById('grenade-holder-text');
  const actions = document.getElementById('grenade-actions');
  const icon = document.getElementById('grenade-icon');
  
  const isMyTurn = currentGrenadeHolder === playerId;
  
  if (isMyTurn) {
    holderText.textContent = 'You have the grenade!';
    holderText.style.color = '#ff6600';
    actions.style.display = 'block';
    icon.style.display = 'block';
    
    // Populate target dropdown with other players
    const targetSelect = document.getElementById('grenade-target-select');
    targetSelect.innerHTML = '<option value="">Select target...</option>';
    
    // Use availablePlayers from payload or fallback to global activePlayers
    const players = payload.availablePlayers || activePlayers;
    players.forEach(player => {
      if (player.id !== playerId) {
        const option = document.createElement('option');
        option.value = player.id;
        option.textContent = player.name;
        targetSelect.appendChild(option);
      }
    });
    
    playWarningSound();
  } else {
    holderText.textContent = `${payload.grenadeHolderName} has the grenade`;
    holderText.style.color = '#ffffff';
    actions.style.display = 'none';
    icon.style.display = 'block';
  }
}

/**
 * Handle pass grenade button
 */
function handlePassGrenade() {
  if (checkForFreezeSabotage()) return;
  
  const targetSelect = document.getElementById('grenade-target-select');
  const targetId = targetSelect.value;
  
  if (!targetId) {
    alert('Please select a target player');
    return;
  }
  
  // Send pass
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.PASS_GRENADE,
    payload: {
      playerId: playerId,
      targetId: targetId,
      timestamp: Date.now()
    }
  }));
  
  document.getElementById('btn-pass-grenade').disabled = true;
  document.getElementById('grenade-holder-text').textContent = 'Passing grenade...';
  
  playSubmitSound();
  
  setTimeout(() => {
    document.getElementById('btn-pass-grenade').disabled = false;
  }, 1000);
}

/**
 * Handle grenade explosion
 */
function handleGrenadeExplosion(payload) {
  const { eliminatedPlayers } = payload;
  const wasEliminated = eliminatedPlayers.includes(playerId);
  
  const icon = document.getElementById('grenade-icon');
  icon.textContent = '💥';
  icon.style.fontSize = '12rem';
  
  const holderText = document.getElementById('grenade-holder-text');
  
  if (wasEliminated) {
    holderText.textContent = 'BOOM! You were eliminated!';
    holderText.style.color = '#ff0000';
    playBurnedSound();
  } else {
    holderText.textContent = 'You survived!';
    holderText.style.color = '#4CAF50';
    playSafeSound();
  }
  
  document.getElementById('grenade-actions').style.display = 'none';
  
  // Reset icon after 2 seconds
  setTimeout(() => {
    icon.textContent = '💣';
    icon.style.fontSize = '8rem';
  }, 2000);
}

/**
 * Handle grenade round results
 */
function handleGrenadeResults(payload) {
  const { results } = payload;
  const myResults = results.find(r => r.playerId === playerId);
  
  if (myResults) {
    const holderText = document.getElementById('grenade-holder-text');
    holderText.textContent = `Round complete! You earned ${myResults.points} points`;
  }
}

// ============================================
// SPELL WEAVING HANDLERS
// ============================================

let spellPattern = [];
let playerPatternInput = [];
let spellCanvas = null;
let spellCtx = null;

/**
 * Handle spell game state updates
 */
function handleSpellGameState(payload) {
  const { type } = payload;
  
  switch (type) {
    case 'INSTRUCTIONS':
      showScreen('waiting');
      const waitingMsgSpell = document.getElementById('waiting-text');
      if (waitingMsgSpell) {
        waitingMsgSpell.textContent = payload.message || 'Get ready...';
      }
      break;
      
    case 'SPELL_START':
      showScreen('screen-spell');
      document.getElementById('spell-name').textContent = payload.spellName;
      document.getElementById('spell-display').textContent = `Spell ${payload.spellNumber}/${payload.maxSpells}`;
      
      // Initialize canvas if needed
      if (!spellCanvas) {
        spellCanvas = document.getElementById('spell-pattern-canvas');
        spellCtx = spellCanvas.getContext('2d');
        spellCanvas.width = 400;
        spellCanvas.height = 400;
      }
      
      clearSpellCanvas();
      document.getElementById('spell-input-grid').style.display = 'none';
      document.getElementById('btn-spell-submit').style.display = 'none';
      document.getElementById('spell-feedback').textContent = 'Watch the pattern...';
      playerPatternInput = [];
      break;
      
    case 'PATTERN_STEP':
      drawSpellNode(payload.segmentIndex, payload.step, payload.totalSteps);
      break;
      
    case 'PATTERN_COMPLETE':
      document.getElementById('spell-input-grid').style.display = 'grid';
      document.getElementById('btn-spell-submit').style.display = 'block';
      document.getElementById('spell-feedback').textContent = 'Trace the pattern!';
      clearSpellCanvas();
      
      // Start countdown timer if provided
      if (payload.timeLimit) {
        startCountdown(payload.timeLimit);
      }
      break;
      
    case 'SPELL_RESULTS':
      handleSpellResults(payload);
      break;
      
    case 'FINAL_RESULTS':
      showScreen('waiting');
      const finalMsgSpell = document.getElementById('waiting-text');
      if (finalMsgSpell) {
        finalMsgSpell.textContent = 'Game Complete! Check the projector for final results.';
      }
      stopCountdown();
      break;
  }
}

/**
 * Draw spell pattern animation
 */
function drawSpellNode(segmentIndex, step, total) {
  if (!spellCtx) return;
  
  const centerX = spellCanvas.width / 2;
  const centerY = spellCanvas.height / 2;
  const radius = 150;
  
  // Calculate position (8 segments around circle)
  const angle = (segmentIndex / 8) * Math.PI * 2 - Math.PI / 2;
  const x = centerX + radius * Math.cos(angle);
  const y = centerY + radius * Math.sin(angle);
  
  // Draw node
  spellCtx.fillStyle = '#9C27B0';
  spellCtx.beginPath();
  spellCtx.arc(x, y, 20, 0, Math.PI * 2);
  spellCtx.fill();
  
  // Draw number
  spellCtx.fillStyle = '#ffffff';
  spellCtx.font = 'bold 16px Arial';
  spellCtx.textAlign = 'center';
  spellCtx.textBaseline = 'middle';
  spellCtx.fillText(step.toString(), x, y);
}

/**
 * Draw connection between segments
 */
function drawSpellConnection(fromSegment, toSegment) {
  if (!spellCtx) return;
  
  const centerX = spellCanvas.width / 2;
  const centerY = spellCanvas.height / 2;
  const radius = 150;
  
  const angle1 = (fromSegment / 8) * Math.PI * 2 - Math.PI / 2;
  const x1 = centerX + radius * Math.cos(angle1);
  const y1 = centerY + radius * Math.sin(angle1);
  
  const angle2 = (toSegment / 8) * Math.PI * 2 - Math.PI / 2;
  const x2 = centerX + radius * Math.cos(angle2);
  const y2 = centerY + radius * Math.sin(angle2);
  
  spellCtx.strokeStyle = '#FFD700';
  spellCtx.lineWidth = 3;
  spellCtx.beginPath();
  spellCtx.moveTo(x1, y1);
  spellCtx.lineTo(x2, y2);
  spellCtx.stroke();
}

/**
 * Clear spell canvas
 */
function clearSpellCanvas() {
  if (!spellCtx) return;
  spellCtx.clearRect(0, 0, spellCanvas.width, spellCanvas.height);
  
  // Draw circle outline
  const centerX = spellCanvas.width / 2;
  const centerY = spellCanvas.height / 2;
  const radius = 150;
  
  spellCtx.strokeStyle = 'rgba(156, 39, 176, 0.3)';
  spellCtx.lineWidth = 2;
  spellCtx.beginPath();
  spellCtx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  spellCtx.stroke();
  
  // Draw segment markers
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);
    
    spellCtx.fillStyle = 'rgba(156, 39, 176, 0.5)';
    spellCtx.beginPath();
    spellCtx.arc(x, y, 8, 0, Math.PI * 2);
    spellCtx.fill();
  }
}

/**
 * Handle spell segment button click
 */
function handleSpellSegmentClick(segmentIndex) {
  if (checkForFreezeSabotage()) return;
  
  playerPatternInput.push(segmentIndex);
  
  // Visual feedback
  const buttons = document.querySelectorAll('.spell-segment-btn');
  buttons[segmentIndex].classList.add('selected');
  
  // Draw on canvas
  if (playerPatternInput.length > 1) {
    const prevSegment = playerPatternInput[playerPatternInput.length - 2];
    drawSpellConnection(prevSegment, segmentIndex);
  }
  drawSpellNode(segmentIndex, playerPatternInput.length, 0);
  
  // Update feedback
  document.getElementById('spell-feedback').textContent = 
    `Pattern: ${playerPatternInput.map(s => s + 1).join(' → ')}`;
  
  playSubmitSound();
}

/**
 * Submit spell pattern
 */
function handleSpellSubmit() {
  if (checkForFreezeSabotage()) return;
  
  if (playerPatternInput.length === 0) {
    document.getElementById('spell-feedback').textContent = 'Tap segments first!';
    return;
  }
  
  // Send submission
  ws.send(JSON.stringify({
    type: CLIENT_EVENTS.SUBMIT_PATTERN,
    payload: {
      playerId: playerId,
      pattern: playerPatternInput,
      timestamp: Date.now()
    }
  }));
  
  // Disable buttons
  document.querySelectorAll('.spell-segment-btn').forEach(btn => {
    btn.disabled = true;
    btn.style.opacity = '0.5';
  });
  document.getElementById('btn-spell-submit').disabled = true;
  document.getElementById('spell-feedback').textContent = 'Pattern submitted!';
  
  playSubmitSound();
}

/**
 * Handle spell results
 */
function handleSpellResults(payload) {
  const { results } = payload;
  const myResults = results.find(r => r.playerId === playerId);
  
  if (myResults) {
    const accuracy = myResults.accuracy;
    const points = myResults.points;
    const feedback = document.getElementById('spell-feedback');
    
    feedback.textContent = `Accuracy: ${accuracy}% - +${points} points`;
    
    if (accuracy >= 80) {
      feedback.style.color = '#4CAF50';
      playSafeSound();
    } else if (accuracy >= 50) {
      feedback.style.color = '#FFD700';
    } else {
      feedback.style.color = '#ff6600';
      playBurnedSound();
    }
  }
  
  // Reset for next spell
  setTimeout(() => {
    playerPatternInput = [];
    clearSpellCanvas();
    document.querySelectorAll('.spell-segment-btn').forEach(btn => {
      btn.classList.remove('selected');
      btn.disabled = false;
      btn.style.opacity = '1';
    });
    document.getElementById('btn-spell-submit').disabled = false;
  }, 2000);
}

// Initialize when DOM is ready
init();


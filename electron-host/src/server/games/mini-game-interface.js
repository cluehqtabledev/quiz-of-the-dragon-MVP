/**
 * Mini-Game Interface
 * Base class for all Round Table mini-games
 * All games must extend this and implement required methods
 */

import { MINIGAME_STATES } from '../../../../shared/types.js';

export class IMiniGame {
  /**
   * @param {Object} sessionManager - Reference to session manager
   * @param {string} id - Unique game identifier
   * @param {string} name - Display name
   * @param {number} minTimeRequired - Minimum time in minutes
   */
  constructor(sessionManager, id, name, minTimeRequired) {
    if (new.target === IMiniGame) {
      throw new TypeError('Cannot construct IMiniGame instances directly');
    }

    this.sessionManager = sessionManager;
    this.id = id;
    this.name = name;
    this.minTimeRequired = minTimeRequired;
    this.maxQuestions = 0;
    this.state = MINIGAME_STATES.INIT;
    this.currentQuestion = 0;
    this.submissions = new Map();
    this.results = [];
  }

  // ============================================
  // LIFECYCLE METHODS (must be implemented)
  // ============================================

  /**
   * Initialize game data and prepare for start
   * @returns {Promise<void>}
   */
  async initialize() {
    throw new Error('initialize() must be implemented by subclass');
  }

  /**
   * Start the game and transition to first state
   * @returns {Promise<void>}
   */
  async start() {
    throw new Error('start() must be implemented by subclass');
  }

  /**
   * Clean up and finalize game results
   * @returns {Promise<void>}
   */
  async end() {
    throw new Error('end() must be implemented by subclass');
  }

  // ============================================
  // STATE MANAGEMENT
  // ============================================

  /**
   * Get current game state for broadcasting
   * @returns {Object}
   */
  getState() {
    return {
      id: this.id,
      name: this.name,
      state: this.state,
      currentQuestion: this.currentQuestion,
      maxQuestions: this.maxQuestions,
      submissions: Array.from(this.submissions.entries())
    };
  }

  /**
   * Transition to a new game state
   * @param {string} newState - MINIGAME_STATES value
   */
  transitionTo(newState) {
    const validStates = Object.values(MINIGAME_STATES);
    if (!validStates.includes(newState)) {
      throw new Error(`Invalid minigame state: ${newState}`);
    }

    console.log(`[${this.name}] State transition: ${this.state} → ${newState}`);
    this.state = newState;
    this.broadcastState();
  }

  /**
   * Check if in specific state
   * @param {string} state - MINIGAME_STATES value
   * @returns {boolean}
   */
  isInState(state) {
    return this.state === state;
  }

  /**
   * Get game metadata for broadcasting
   * @returns {Object}
   */
  getMetadata() {
    return {
      id: this.id,
      name: this.name,
      minTimeRequired: this.minTimeRequired
    };
  }

  // ============================================
  // PLAYER INTERACTION (must be implemented)
  // ============================================

  /**
   * Handle player input during game
   * @param {string} playerId - Player identifier
   * @param {any} inputData - Input payload
   * @returns {Promise<void>}
   */
  async handlePlayerInput(playerId, inputData) {
    throw new Error('handlePlayerInput() must be implemented by subclass');
  }

  // ============================================
  // RESULTS CALCULATION (must be implemented)
  // ============================================

  /**
   * Calculate round/game results
   * @returns {Promise<Object>}
   */
  async calculateResults() {
    throw new Error('calculateResults() must be implemented by subclass');
  }

  /**
   * Award coins to players based on results
   * @returns {Promise<void>}
   */
  async awardCoins() {
    throw new Error('awardCoins() must be implemented by subclass');
  }

  // ============================================
  // HELPER METHODS (available to all games)
  // ============================================

  /**
   * Get all active players
   * @returns {Array<Object>}
   */
  getPlayers() {
    return this.sessionManager.getPlayers();
  }

  /**
   * Get specific player by ID
   * @param {string} playerId
   * @returns {Object|null}
   */
  getPlayer(playerId) {
    return this.sessionManager.getPlayer(playerId);
  }

  /**
   * Get player role
   * @param {string} playerId
   * @returns {string}
   */
  getPlayerRole(playerId) {
    return this.sessionManager.roleManager.getPlayerRole(playerId);
  }

  /**
   * Check if player is Black Knight
   * @param {string} playerId
   * @returns {boolean}
   */
  isBlackKnight(playerId) {
    return this.sessionManager.roleManager.isBlackKnight(playerId);
  }

  /**
   * Send private information to specific player
   * @param {string} playerId
   * @param {Object} data
   */
  sendPrivateInfo(playerId, data) {
    this.sessionManager.sendPrivateInfo(playerId, data);
  }

  /**
   * Send private message to specific player (alias for sendPrivateInfo)
   * @param {string} playerId
   * @param {Object} data
   */
  sendPrivateMessage(playerId, data) {
    this.sessionManager.sendPrivateInfo(playerId, data);
  }

  /**
   * Award coins to player
   * @param {string} playerId
   * @param {number} amount
   * @param {string} reason
   */
  awardCoinsToPlayer(playerId, amount, reason) {
    this.sessionManager.economyManager.awardCoins(playerId, amount, reason);
  }

  /**
   * Broadcast current state to all clients
   */
  broadcastState() {
    this.sessionManager.broadcastMiniGameState(this.getState());
  }

  /**
   * Broadcast custom game state data to all clients
   * Used by games that need to send specific state updates
   * @param {Object} data - Custom game state data
   */
  broadcastGameState(data) {
    this.sessionManager.broadcastMiniGameState({
      gameId: this.id,
      ...data
    });
  }

  /**
   * Trigger animation on projector
   * @param {string} animationType
   * @param {Object} animationData
   */
  triggerAnimation(animationType, animationData) {
    this.sessionManager.triggerAnimation(animationType, animationData);
  }

  /**
   * Start a timer with callback
   * @param {number} duration - Duration in milliseconds
   * @param {Function} callback - Function to call on timeout
   * @returns {NodeJS.Timeout}
   */
  startTimer(duration, callback) {
    return setTimeout(callback, duration);
  }

  /**
   * Wait for specified time (async)
   * @param {number} ms - Milliseconds to wait
   * @returns {Promise<void>}
   */
  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Clear existing timer
   * @param {NodeJS.Timeout} timer
   */
  clearTimer(timer) {
    if (timer) {
      clearTimeout(timer);
    }
  }

  /**
   * Reset game for replay
   */
  reset() {
    this.state = MINIGAME_STATES.INIT;
    this.currentQuestion = 0;
    this.submissions.clear();
    this.results = [];
  }

  /**
   * Get game metadata
   * @returns {Object}
   */
  getMetadata() {
    return {
      id: this.id,
      name: this.name,
      minTimeRequired: this.minTimeRequired,
      maxQuestions: this.maxQuestions
    };
  }
}

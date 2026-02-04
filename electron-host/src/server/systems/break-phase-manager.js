/**
 * Break Phase Manager
 * Handles break periods between mini-games
 * Manages timer, bank display, hint purchasing, and sabotage activation
 */

import { SESSION_CONFIG } from '../../../../shared/types.js';
import { SERVER_EVENTS } from '../../../../shared/events.js';

// Available hints and their costs
const HINTS = {
  REVEAL_ANSWER: { name: 'Reveal Answer', cost: 50, description: 'See the correct answer before submitting (next question only)' },
  EXTRA_TIME: { name: 'Extra Time', cost: 30, description: 'Get +10 seconds on the next question timer' },
  ELIMINATE_WRONG: { name: 'Eliminate Wrong Options', cost: 40, description: 'Remove incorrect options from multiple choice' },
  PEEK_OTHERS: { name: 'Peek at Others', cost: 35, description: 'See what other players submitted' }
};

// Available sabotages and their costs
const SABOTAGES = {
  SWAP_ANSWER: { name: 'Swap Answers', cost: 75, description: 'Swap your answer with another player after submission', requiresTarget: true },
  FREEZE_PLAYER: { name: 'Freeze Player', cost: 80, description: 'Prevent a player from submitting for 5 seconds', requiresTarget: true },
  SCRAMBLE_UI: { name: 'Scramble UI', cost: 60, description: 'Scramble another player\'s answer options', requiresTarget: true },
  STEAL_COINS: { name: 'Steal Coins', cost: 100, description: 'Steal 25 coins from another player', requiresTarget: true }
};

export class BreakPhaseManager {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.isActive = false;
    this.breakTimer = null;
    this.startTime = null;
    this.duration = SESSION_CONFIG.BREAK_DURATION * 60 * 1000;  // Convert to ms
    this.remainingTime = this.duration;
    
    // Hint and sabotage tracking
    this.activeHints = new Map();  // playerId -> Set of hint types
    this.activeSabotages = new Map();  // playerId -> Array of {type, target, data}
    this.purchaseHistory = [];  // Track all purchases
  }

  /**
   * Start break phase
   * @param {number|null} customDuration - Optional custom duration in ms
   */
  start(customDuration = null) {
    if (this.isActive) {
      console.warn('[BreakPhaseManager] Break already active');
      return;
    }

    this.isActive = true;
    this.startTime = Date.now();
    this.duration = customDuration || this.duration;
    this.remainingTime = this.duration;

    // Broadcast break start with available items
    this.sessionManager.broadcast(SERVER_EVENTS.BREAK_START, {
      duration: this.duration,
      bankTotal: this.sessionManager.economyManager.getBankTotal(),
      playerBalances: this.sessionManager.economyManager.getAllBalances(),
      availableHints: this.getAvailableHints(),
      availableSabotages: this.getAvailableSabotages()
    });

    // Start countdown timer
    this.startTimer();

    console.log(`[BreakPhaseManager] Break started: ${this.duration / 1000}s duration`);
  }

  /**
   * Start countdown timer
   */
  startTimer() {
    // Update every second
    this.breakTimer = setInterval(() => {
      const elapsed = Date.now() - this.startTime;
      this.remainingTime = Math.max(0, this.duration - elapsed);

      // Broadcast remaining time
      this.sessionManager.broadcast(SERVER_EVENTS.GAME_STATE_UPDATE, {
        breakTimeRemaining: Math.ceil(this.remainingTime / 1000)
      });

      // Check if time expired
      if (this.remainingTime <= 0) {
        this.end();
      }
    }, 1000);
  }

  /**
   * End break phase
   */
  end() {
    if (!this.isActive) {
      return;
    }

    this.clearTimer();
    this.isActive = false;

    // Broadcast break end
    this.sessionManager.broadcast(SERVER_EVENTS.BREAK_END, {
      bankTotal: this.sessionManager.economyManager.getBankTotal()
    });

    console.log('[BreakPhaseManager] Break ended');

    // Notify session manager to continue
    this.sessionManager.onBreakComplete();
  }

  /**
   * Clear countdown timer
   */
  clearTimer() {
    if (this.breakTimer) {
      clearInterval(this.breakTimer);
      this.breakTimer = null;
    }
  }

  /**
   * Get remaining time in seconds
   * @returns {number}
   */
  getRemainingTime() {
    return Math.ceil(this.remainingTime / 1000);
  }

  /**
   * Skip break (manual override)
   */
  skip() {
    if (!this.isActive) {
      console.warn('[BreakPhaseManager] No break active to skip');
      return;
    }

    console.log('[BreakPhaseManager] Break skipped manually');
    this.end();
  }

  /**
   * Handle hint purchase
   * @param {string} playerId
   * @param {string} hintType
   * @returns {Object} Result with success status
   */
  purchaseHint(playerId, hintType) {
    if (!this.isActive) {
      return { success: false, error: 'No active break phase' };
    }

    const hint = HINTS[hintType];
    if (!hint) {
      return { success: false, error: 'Invalid hint type' };
    }

    // Check if player has enough coins
    const playerBalance = this.sessionManager.economyManager.getPlayerBalance(playerId);
    if (playerBalance < hint.cost) {
      return { success: false, error: 'Insufficient coins' };
    }

    // Deduct coins
    this.sessionManager.economyManager.spendCoins(playerId, hint.cost, `Purchased hint: ${hint.name}`);

    // Track active hint
    if (!this.activeHints.has(playerId)) {
      this.activeHints.set(playerId, new Set());
    }
    this.activeHints.get(playerId).add(hintType);

    // Log purchase
    this.purchaseHistory.push({
      playerId,
      type: 'hint',
      item: hintType,
      cost: hint.cost,
      timestamp: Date.now()
    });

    console.log(`[BreakPhaseManager] ${playerId} purchased hint: ${hint.name} for ${hint.cost} coins`);

    // Broadcast purchase to all players
    this.sessionManager.broadcast(SERVER_EVENTS.GAME_STATE_UPDATE, {
      type: 'HINT_PURCHASED',
      playerId,
      hintType,
      hintName: hint.name,
      playerBalance: this.sessionManager.economyManager.getPlayerBalance(playerId)
    });

    return { success: true, hint };
  }

  /**
   * Handle sabotage activation
   * @param {string} playerId
   * @param {string} sabotageType
   * @param {string|null} targetPlayerId
   * @returns {Object} Result with success status
   */
  activateSabotage(playerId, sabotageType, targetPlayerId = null) {
    if (!this.isActive) {
      return { success: false, error: 'No active break phase' };
    }

    const sabotage = SABOTAGES[sabotageType];
    if (!sabotage) {
      return { success: false, error: 'Invalid sabotage type' };
    }

    // Check if target required
    if (sabotage.requiresTarget && !targetPlayerId) {
      return { success: false, error: 'Target player required' };
    }

    // Can't target yourself
    if (targetPlayerId === playerId) {
      return { success: false, error: 'Cannot target yourself' };
    }

    // Check if player has enough coins
    const playerBalance = this.sessionManager.economyManager.getPlayerBalance(playerId);
    if (playerBalance < sabotage.cost) {
      return { success: false, error: 'Insufficient coins' };
    }

    // Deduct coins
    this.sessionManager.economyManager.spendCoins(playerId, sabotage.cost, `Purchased sabotage: ${sabotage.name}`);

    // Track active sabotage
    if (!this.activeSabotages.has(playerId)) {
      this.activeSabotages.set(playerId, []);
    }
    this.activeSabotages.get(playerId).push({
      type: sabotageType,
      target: targetPlayerId,
      timestamp: Date.now()
    });

    // Log purchase
    this.purchaseHistory.push({
      playerId,
      type: 'sabotage',
      item: sabotageType,
      target: targetPlayerId,
      cost: sabotage.cost,
      timestamp: Date.now()
    });

    console.log(`[BreakPhaseManager] ${playerId} activated sabotage: ${sabotage.name} on ${targetPlayerId || 'all'} for ${sabotage.cost} coins`);

    // Broadcast sabotage activation (only to saboteur, keep secret from target)
    this.sessionManager.sendToPlayer(playerId, SERVER_EVENTS.PRIVATE_INFO, {
      type: 'SABOTAGE_ACTIVATED',
      sabotageType,
      sabotageName: sabotage.name,
      target: targetPlayerId
    });

    return { success: true, sabotage };
  }

  /**
   * Check if player has active hint
   * @param {string} playerId
   * @param {string} hintType
   * @returns {boolean}
   */
  hasActiveHint(playerId, hintType) {
    return this.activeHints.has(playerId) && this.activeHints.get(playerId).has(hintType);
  }

  /**
   * Use and consume a hint
   * @param {string} playerId
   * @param {string} hintType
   */
  consumeHint(playerId, hintType) {
    if (this.activeHints.has(playerId)) {
      this.activeHints.get(playerId).delete(hintType);
      console.log(`[BreakPhaseManager] ${playerId} used hint: ${hintType}`);
    }
  }

  /**
   * Get active sabotages for a player
   * @param {string} playerId
   * @returns {Array}
   */
  getActiveSabotages(playerId) {
    return this.activeSabotages.get(playerId) || [];
  }

  /**
   * Consume a sabotage after use
   * @param {string} playerId
   * @param {string} sabotageType
   */
  consumeSabotage(playerId, sabotageType) {
    if (this.activeSabotages.has(playerId)) {
      const sabotages = this.activeSabotages.get(playerId);
      const index = sabotages.findIndex(s => s.type === sabotageType);
      if (index !== -1) {
        sabotages.splice(index, 1);
        console.log(`[BreakPhaseManager] ${playerId} used sabotage: ${sabotageType}`);
      }
    }
  }

  /**
   * Get available hints with prices
   * @returns {Object}
   */
  getAvailableHints() {
    return HINTS;
  }

  /**
   * Get available sabotages with prices
   * @returns {Object}
   */
  getAvailableSabotages() {
    return SABOTAGES;
  }

  /**
   * Get break state
   * @returns {Object}
   */
  getState() {
    return {
      isActive: this.isActive,
      startTime: this.startTime,
      duration: this.duration,
      remainingTime: this.remainingTime,
      bankTotal: this.sessionManager.economyManager.getBankTotal(),
      availableHints: HINTS,
      availableSabotages: SABOTAGES,
      purchaseHistory: this.purchaseHistory
    };
  }

  /**
   * Reset for new session
   */
  reset() {
    this.clearTimer();
    this.isActive = false;
    this.startTime = null;
    this.remainingTime = this.duration;
    this.activeHints.clear();
    this.activeSabotages.clear();
    this.purchaseHistory = [];
    console.log('[BreakPhaseManager] Break phase reset');
  }
}

/**
 * Economy Manager
 * Handles coin tracking, banking, and transactions
 * Manages individual player coins and shared bank
 */

import { SERVER_EVENTS } from '../../../../shared/events.js';

export class EconomyManager {
  constructor(sessionManager) {
    this.sessionManager = sessionManager;
    this.playerCoins = new Map();  // playerId -> coin count
    this.sharedBank = 0;
    this.transactionHistory = [];
  }

  /**
   * Initialize economy for all players
   * @param {Array<string>} playerIds
   */
  initialize(playerIds) {
    this.playerCoins.clear();
    this.sharedBank = 0;
    this.transactionHistory = [];

    playerIds.forEach(playerId => {
      this.playerCoins.set(playerId, 0);
    });

    console.log(`[EconomyManager] Initialized for ${playerIds.length} players`);
  }

  /**
   * Award coins to a player
   * @param {string} playerId
   * @param {number} amount
   * @param {string} reason
   * @param {boolean} autoBank - Whether to automatically bank coins
   */
  awardCoins(playerId, amount, reason, autoBank = true) {
    if (!this.playerCoins.has(playerId)) {
      console.warn(`[EconomyManager] Player ${playerId} not found in economy`);
      return;
    }

    const currentCoins = this.playerCoins.get(playerId);
    const newTotal = currentCoins + amount;
    this.playerCoins.set(playerId, newTotal);

    // Create transaction record
    const transaction = {
      playerId,
      amount,
      reason,
      timestamp: Date.now(),
      banked: autoBank
    };

    this.transactionHistory.push(transaction);

    // Auto-bank if enabled
    if (autoBank) {
      this.bankCoins(playerId, amount);
    }

    // Broadcast coin award
    this.sessionManager.broadcast(SERVER_EVENTS.COINS_AWARDED, {
      playerId,
      amount,
      reason,
      newTotal,
      banked: autoBank
    });

    console.log(`[EconomyManager] Awarded ${amount} coins to ${playerId}: ${reason}`);
  }

  /**
   * Bank coins to shared bank
   * @param {string} playerId
   * @param {number} amount
   */
  bankCoins(playerId, amount) {
    this.sharedBank += amount;

    this.sessionManager.broadcast(SERVER_EVENTS.BANK_UPDATE, {
      bankTotal: this.sharedBank,
      contributedBy: playerId,
      contribution: amount
    });

    console.log(`[EconomyManager] Banked ${amount} coins. New bank total: ${this.sharedBank}`);
  }

  /**
   * Spend coins from player's balance
   * @param {string} playerId
   * @param {number} amount
   * @param {string} reason
   * @returns {boolean} - Success status
   */
  spendCoins(playerId, amount, reason) {
    if (!this.playerCoins.has(playerId)) {
      return false;
    }

    const currentCoins = this.playerCoins.get(playerId);
    if (currentCoins < amount) {
      console.warn(`[EconomyManager] Insufficient coins for ${playerId}`);
      return false;
    }

    const newTotal = currentCoins - amount;
    this.playerCoins.set(playerId, newTotal);

    const transaction = {
      playerId,
      amount: -amount,
      reason,
      timestamp: Date.now(),
      banked: false
    };

    this.transactionHistory.push(transaction);

    console.log(`[EconomyManager] ${playerId} spent ${amount} coins: ${reason}`);
    return true;
  }

  /**
   * Get player's current coin balance
   * @param {string} playerId
   * @returns {number}
   */
  getPlayerCoins(playerId) {
    return this.playerCoins.get(playerId) || 0;
  }

  /**
   * Get shared bank total
   * @returns {number}
   */
  getBankTotal() {
    return this.sharedBank;
  }

  /**
   * Get all player balances
   * @returns {Object}
   */
  getAllBalances() {
    const balances = {};
    this.playerCoins.forEach((coins, playerId) => {
      balances[playerId] = coins;
    });
    return balances;
  }

  /**
   * Get transaction history
   * @param {string|null} playerId - Filter by player ID, or null for all
   * @returns {Array}
   */
  getTransactionHistory(playerId = null) {
    if (playerId) {
      return this.transactionHistory.filter(t => t.playerId === playerId);
    }
    return this.transactionHistory;
  }

  /**
   * Get player's total earnings
   * @param {string} playerId
   * @returns {number}
   */
  getPlayerEarnings(playerId) {
    return this.transactionHistory
      .filter(t => t.playerId === playerId && t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);
  }

  /**
   * Get player's total spending
   * @param {string} playerId
   * @returns {number}
   */
  getPlayerSpending(playerId) {
    return Math.abs(
      this.transactionHistory
        .filter(t => t.playerId === playerId && t.amount < 0)
        .reduce((sum, t) => sum + t.amount, 0)
    );
  }

  /**
   * Get economy summary
   * @returns {Object}
   */
  getSummary() {
    const playerBalances = this.getAllBalances();
    const totalPlayerCoins = Object.values(playerBalances).reduce((sum, coins) => sum + coins, 0);

    return {
      bankTotal: this.sharedBank,
      playerBalances,
      totalPlayerCoins,
      totalCoinsInSystem: this.sharedBank + totalPlayerCoins,
      transactionCount: this.transactionHistory.length
    };
  }

  /**
   * Reset economy for new session
   */
  reset() {
    this.playerCoins.clear();
    this.sharedBank = 0;
    this.transactionHistory = [];
    console.log('[EconomyManager] Economy reset');
  }

  /**
   * Export economy state for session data
   * @returns {Object}
   */
  exportState() {
    return {
      playerCoins: Array.from(this.playerCoins.entries()),
      sharedBank: this.sharedBank,
      transactionHistory: this.transactionHistory,
      summary: this.getSummary()
    };
  }

  /**
   * Handle player's coin choice (bank vs keep)
   * @param {string} playerId
   * @param {number} amount
   * @param {string} destination - 'bank' or 'keep'
   * @returns {Object} Result with success status
   */
  handleCoinChoice(playerId, amount, destination) {
    if (!this.playerCoins.has(playerId)) {
      return { success: false, error: 'Player not found' };
    }

    const playerBalance = this.playerCoins.get(playerId);
    if (playerBalance < amount) {
      return { success: false, error: 'Insufficient coins' };
    }

    if (destination === 'bank') {
      // Move coins from player to bank
      this.playerCoins.set(playerId, playerBalance - amount);
      this.sharedBank += amount;

      this.transactionHistory.push({
        playerId,
        amount: -amount,
        reason: `Contributed ${amount} to team bank`,
        timestamp: Date.now(),
        banked: true
      });

      console.log(`[EconomyManager] ${playerId} banked ${amount} coins. Bank total: ${this.sharedBank}`);
    } else if (destination === 'keep') {
      // Keep coins - just log the decision
      this.transactionHistory.push({
        playerId,
        amount: 0,
        reason: `Kept ${amount} coins personally`,
        timestamp: Date.now(),
        banked: false
      });

      console.log(`[EconomyManager] ${playerId} kept ${amount} coins personally`);
    } else {
      return { success: false, error: 'Invalid destination' };
    }

    return { success: true };
  }
}
